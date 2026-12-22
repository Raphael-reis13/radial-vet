import "server-only";
import { gerarComGemini } from "./gemini.ts";

/** Há algum provedor de transcrição configurado? */
export const transcricaoConfigurada = () => !!(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);

/**
 * Transcreve áudio em português. Provedor: Gemini (GEMINI_API_KEY, gratuito) se houver chave;
 * senão OpenAI (whisper-1, OPENAI_API_KEY). Devolve null se não houver chave ou se falhar.
 * `dicas` (nomes de clínicas, laudistas) ajudam o modelo a acertar nomes próprios.
 */
export async function transcreverAudio(bytes: ArrayBuffer, mime: string, dicas: string[] = []): Promise<string | null> {
  if (process.env.GEMINI_API_KEY) return transcreverGemini(bytes, mime, dicas);
  return transcreverOpenAI(bytes, mime, dicas);
}

async function transcreverGemini(bytes: ArrayBuffer, mime: string, dicas: string[]): Promise<string | null> {
  const nomes = dicas.length ? ` Nomes que podem aparecer: ${dicas.slice(0, 60).join(", ")}.` : "";
  const texto = await gerarComGemini({
    partes: [
      { text: `Transcreva fielmente este áudio em português do Brasil. É um comando de gestão de uma clínica/empresa de radiografia veterinária (atendimento de raio-x/ECG ou lançamento de despesa).${nomes} Escreva os números em algarismos (ex.: "15", não "quinze"). Responda apenas com a transcrição, sem comentários. Se não houver fala, responda vazio.` },
      { inlineData: { mimeType: mime.split(";")[0] || "audio/ogg", data: Buffer.from(bytes).toString("base64") } },
    ],
  });
  return texto;
}

async function transcreverOpenAI(bytes: ArrayBuffer, mime: string, dicas: string[]): Promise<string | null> {
  const chave = process.env.OPENAI_API_KEY;
  if (!chave) return null;
  try {
    const form = new FormData();
    const ext = mime.includes("ogg") ? "ogg" : mime.includes("mpeg") ? "mp3" : mime.includes("mp4") ? "m4a" : "ogg";
    form.append("file", new Blob([bytes], { type: mime }), `audio.${ext}`);
    form.append("model", "whisper-1");
    form.append("language", "pt");
    if (dicas.length) form.append("prompt", `Atendimento veterinário de raio-x ou despesa operacional. Nomes: ${dicas.slice(0, 60).join(", ")}.`);
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}` },
      body: form,
    });
    if (!r.ok) {
      console.error("[transcrição] falhou:", r.status, (await r.text()).slice(0, 300));
      return null;
    }
    const { text } = (await r.json()) as { text?: string };
    return text?.trim() || null;
  } catch (e) {
    console.error("[transcrição] falhou:", e instanceof Error ? e.message : e);
    return null;
  }
}
