import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Rascunho } from "./rascunho.ts";

/** Campos que a IA devolve. Tudo que a pessoa NÃO disse nesta mensagem vem null. */
const Esquema = z.object({
  fala_de_atendimento: z.boolean(),
  novo_atendimento: z.boolean(),
  clinica: z.string().nullable(),
  animal: z.string().nullable(),
  tutor: z.string().nullable(),
  especie: z.string().nullable(),
  tipo_exame: z.enum(["raio_x", "ecg"]).nullable(),
  projecoes: z.number().nullable(),
  regiao: z.string().nullable(),
  plantao: z.boolean().nullable(),
  laudista: z.string().nullable(),
  data: z.string().nullable(),
  peso_kg: z.number().nullable(),
  idade: z.string().nullable(),
  veterinario: z.string().nullable(),
  observacoes: z.string().nullable(),
});
export type Extracao = z.infer<typeof Esquema>;

const MODELO = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/**
 * Lê uma mensagem de WhatsApp (texto, ou áudio já transcrito) e extrai os campos do atendimento.
 * `rascunho` é o atendimento já em andamento: a mensagem pode ser só uma correção ("laudista Bruna").
 */
export async function extrairAtendimento(p: {
  texto: string;
  hoje: string;
  clinicas: string[];
  laudistas: string[];
  rascunho: Rascunho | null;
}): Promise<Extracao | null> {
  const client = new Anthropic(); // usa ANTHROPIC_API_KEY
  const sistema = [
    "Você lê mensagens de WhatsApp (digitadas ou transcritas de áudio, em português do Brasil) de uma empresa de radiografia veterinária volante e extrai os dados de UM atendimento.",
    "Regras:",
    "- Preencha só o que a pessoa disse NESTA mensagem. O que não foi dito fica null. Nunca invente.",
    "- `clinica` e `laudista`: devolva como a pessoa falou, mas se corresponder claramente a um nome da lista, devolva o nome da lista.",
    "- Palavras como 'cachorro', 'cão', 'gato' vão em `especie` (Cão ou Gato).",
    "- `tipo_exame`: 'ecg' só se falar em ECG/eletrocardiograma; 'raio_x' se falar em raio-x/projeções/chapas/região; senão null.",
    "- `projecoes`: número de projeções/chapas (inteiro).",
    "- `regiao`: parte do corpo radiografada (tórax, abdômen, coluna, membro...).",
    "- `plantao`: true só se disser plantão/urgência fora de horário; senão null.",
    "- `data`: formato AAAA-MM-DD, resolvendo 'hoje', 'ontem', 'anteontem' ou dia da semana a partir da data de hoje. Sem data dita: null.",
    "- `idade`: texto como '8 anos' ou '3 meses'. `peso_kg`: número em kg.",
    "- `fala_de_atendimento`: true se a mensagem traz dados de um atendimento (novo ou correção). False para cumprimentos, perguntas ou assuntos sem relação.",
    "- `novo_atendimento`: true se há um rascunho em andamento mas a mensagem descreve OUTRO atendimento (outro animal/clínica completos). False se for complemento ou correção do rascunho, ou se não há rascunho.",
    `Data de hoje: ${p.hoje}.`,
    `Clínicas cadastradas: ${p.clinicas.join("; ") || "(nenhuma)"}.`,
    `Laudistas cadastrados: ${p.laudistas.join("; ") || "(nenhum)"}.`,
    p.rascunho ? `Rascunho em andamento: ${JSON.stringify(p.rascunho)}` : "Não há rascunho em andamento.",
  ].join("\n");

  try {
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
