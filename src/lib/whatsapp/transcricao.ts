import "server-only";

/**
 * Transcreve áudio em português. Provedor atual: OpenAI (whisper-1), chave em OPENAI_API_KEY.
 * Para trocar de provedor, só esta função muda. Devolve null se não houver chave ou se falhar.
 * `dicas` (nomes de clínicas, laudistas) ajudam o modelo a acertar nomes próprios.
 */
export async function transcreverAudio(bytes: ArrayBuffer, mime: string, dicas: string[] = []): Promise<string | null> {
  const chave = process.env.OPENAI_API_KEY;
  if (!chave) return null;
  try {
    const form = new FormData();
    const ext = mime.includes("ogg") ? "ogg" : mime.includes("mpeg") ? "mp3" : mime.includes("mp4") ? "m4a" : "ogg";
    form.append("file", new Blob([bytes], { type: mime }), `audio.${ext}`);
    form.append("model", "whisper-1");
    form.append("language", "pt");
    if (dicas.length) form.append("prompt", `Atendimento veterinário de raio-x. Nomes: ${dicas.slice(0, 60).join(", ")}.`);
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
