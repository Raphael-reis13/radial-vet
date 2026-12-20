import "server-only";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** Modelo do Gemini. "gemini-flash-latest" acompanha o Flash vigente; GEMINI_MODEL fixa um específico. */
export const modeloGemini = () => process.env.GEMINI_MODEL || "gemini-flash-latest";

export type ParteGemini = { text: string } | { inlineData: { mimeType: string; data: string } };

/**
 * Chama o Gemini (chave gratuita do Google AI Studio em GEMINI_API_KEY) e devolve o texto da resposta.
 * Devolve null se não houver chave ou se falhar. Nunca lança erro.
 */
export async function gerarComGemini(p: { sistema?: string; partes: ParteGemini[]; json?: boolean }): Promise<string | null> {
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) return null;
  try {
    const corpoEnvio = JSON.stringify({
      ...(p.sistema ? { systemInstruction: { parts: [{ text: p.sistema }] } } : {}),
      contents: [{ role: "user", parts: p.partes }],
      generationConfig: { temperature: 0, ...(p.json ? { responseMimeType: "application/json" } : {}) },
    });
    let r: Response | null = null;
    // 503 (alta demanda) e 429 (limite) costumam passar em segundos: tenta até 3 vezes.
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      r = await fetch(`${BASE}/${modeloGemini()}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": chave, "Content-Type": "application/json" },
        body: corpoEnvio,
      });
      if (r.ok || (r.status !== 503 && r.status !== 429) || tentativa === 3) break;
      console.error("[gemini] ocupado, tentando de novo:", r.status);
      await new Promise((ok) => setTimeout(ok, tentativa * 1500));
    }
    if (!r || !r.ok) {
      console.error("[gemini] falhou:", r?.status, ((await r?.text()) ?? "").slice(0, 400));
      return null;
    }
    const corpo = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const texto = (corpo.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? "").join("").trim();
    return texto || null;
  } catch (e) {
    console.error("[gemini] falhou:", e instanceof Error ? e.message : e);
    return null;
  }
}
