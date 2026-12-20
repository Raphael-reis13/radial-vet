import "server-only";
import { candidatosGemini, selecionarModelosGemini, type ModeloGeminiMeta } from "./gemini-modelos.ts";

const RAIZ = "https://generativelanguage.googleapis.com/v1beta";

export type ParteGemini = { text: string } | { inlineData: { mimeType: string; data: string } };

let cache: { modelos: string[]; expiraEm: number } | null = null;

/** Pergunta ao Google quais modelos esta chave pode usar agora (guarda 15 min). Falhou? devolve lista vazia. */
async function modelosAtivos(chave: string): Promise<string[]> {
  if (cache && cache.expiraEm > Date.now()) return cache.modelos;
  try {
    const r = await fetch(`${RAIZ}/models?pageSize=100`, { headers: { "x-goog-api-key": chave } });
    if (!r.ok) return [];
    const { models } = (await r.json()) as { models?: ModeloGeminiMeta[] };
    const modelos = selecionarModelosGemini(models ?? []);
    if (modelos.length) cache = { modelos, expiraEm: Date.now() + 15 * 60 * 1000 };
    return modelos;
  } catch {
    return [];
  }
}

/**
 * Chama o Gemini (chave gratuita do Google AI Studio em GEMINI_API_KEY) e devolve o texto da resposta.
 * Descobre sozinho os modelos Flash disponíveis para a chave e, se um deles estiver sem cota (429),
 * sobrecarregado (503) ou aposentado (404), passa para o próximo; se todos falharem por falta de
 * capacidade, espera um pouco e repete a rodada uma vez. GEMINI_MODEL (opcional) vira a 1ª escolha.
 * Devolve null se não houver chave ou se falhar. Nunca lança erro.
 */
export async function gerarComGemini(p: { sistema?: string; partes: ParteGemini[]; json?: boolean }): Promise<string | null> {
  const chave = (process.env.GEMINI_API_KEY || "").trim();
  if (!chave) return null;
  try {
    const candidatos = candidatosGemini((process.env.GEMINI_MODEL || "").trim(), await modelosAtivos(chave));
    const corpo = JSON.stringify({
      ...(p.sistema ? { systemInstruction: { parts: [{ text: p.sistema }] } } : {}),
      contents: [{ role: "user", parts: p.partes }],
      generationConfig: { temperature: 0, ...(p.json ? { responseMimeType: "application/json" } : {}) },
    });

    for (let rodada = 1; rodada <= 2; rodada++) {
      let temporario = false;
      for (const modelo of candidatos) {
        const r = await fetch(`${RAIZ}/models/${encodeURIComponent(modelo)}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": chave, "Content-Type": "application/json" },
          body: corpo,
        });
        if (r.ok) {
          const json = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
          const texto = (json.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? "").join("").trim();
          if (texto) return texto;
          continue; // resposta vazia: tenta o próximo modelo
        }
        console.error(`[gemini] ${modelo} falhou:`, r.status, (await r.text().catch(() => "")).slice(0, 300));
        if (r.status === 429 || r.status >= 500) temporario = true;
        // 400/401/403 = chave ou pedido inválido: outro modelo não resolve
        if (r.status !== 404 && r.status !== 429 && r.status < 500) return null;
      }
      if (!temporario) break;
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    return null;
  } catch (e) {
    console.error("[gemini] falhou:", e instanceof Error ? e.message : e);
    return null;
  }
}
