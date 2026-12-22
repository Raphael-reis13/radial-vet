import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Rascunho } from "./rascunho.ts";
import type { RascunhoDespesa } from "./rascunho-despesa.ts";
import { Esquema, INSTRUCAO_JSON, lerJsonExtracao, montarSistema, type Extracao } from "./esquema.ts";
import { gerarComGemini } from "./gemini.ts";

export type { Extracao };

const MODELO = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/**
 * Lê uma mensagem (texto, ou áudio já transcrito) e extrai os campos de atendimento ou despesa.
 * `rascunho` é o lançamento já em andamento: a mensagem pode ser só uma correção.
 * Provedor: Gemini (GEMINI_API_KEY, gratuito) se houver chave; senão Claude (ANTHROPIC_API_KEY).
 * IA_PROVEDOR=anthropic força o Claude mesmo havendo chave do Gemini.
 */
export async function extrairAtendimento(p: {
  texto: string;
  hoje: string;
  clinicas: string[];
  laudistas: string[];
  categorias?: string[];
  rascunho: Rascunho | RascunhoDespesa | null;
  tipoRascunho?: "atendimento" | "despesa" | null;
  /** O que ainda falta no rascunho (ajuda a IA a entender respostas curtas). */
  faltando?: string[];
}): Promise<Extracao | null> {
  const sistema = montarSistema(p);
  const usarGemini = !!process.env.GEMINI_API_KEY && process.env.IA_PROVEDOR !== "anthropic";

  if (usarGemini) {
    const bruto = await gerarComGemini({ sistema: sistema + "\n" + INSTRUCAO_JSON, partes: [{ text: p.texto }], json: true });
    return bruto ? lerJsonExtracao(bruto) : null;
  }

  try {
    const client = new Anthropic(); // usa ANTHROPIC_API_KEY
    const resposta = await client.messages.parse({
      model: MODELO,
      max_tokens: 2000,
      system: sistema,
      messages: [{ role: "user", content: p.texto }],
      output_config: { effort: "low", format: zodOutputFormat(Esquema) },
    });
    if (resposta.stop_reason === "refusal") return null;
    return resposta.parsed_output ?? null;
  } catch (e) {
    console.error("[extração] falhou:", e instanceof Error ? e.message : e);
    return null;
  }
}
