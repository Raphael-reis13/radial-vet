/** Parte pura (sem rede) da escolha de modelos do Gemini. Testável sem o servidor. */

export type ModeloGeminiMeta = { name?: string; supportedGenerationMethods?: string[] };

const PROIBIDOS = ["embedding", "imagen", "veo", "tts", "aqa", "robotics", "computer-use", "image", "native-audio", "live"];

/**
 * Filtra a lista do endpoint ListModels do Google: só modelos "gemini-" que aceitam generateContent
 * (sem embedding, imagem, vídeo, voz). Ordena do mais indicado ao menos: Flash, geração mais nova, estável antes de preview.
 */
export function selecionarModelosGemini(modelos: ModeloGeminiMeta[]): string[] {
  const validos = modelos
    .filter((m) => {
      if (!m.name || !m.supportedGenerationMethods?.includes("generateContent")) return false;
      const id = m.name.replace(/^models\//, "").toLowerCase();
      return id.startsWith("gemini-") && !PROIBIDOS.some((p) => id.includes(p));
    })
    .map((m) => (m.name as string).replace(/^models\//, ""));

  const nota = (id: string): number => {
    let s = 0;
    if (id.includes("flash")) s += 100;
    if (id.includes("flash-lite")) s += 10;
    if (id.includes("latest")) s += 15;
    if (id.includes("preview") || id.includes("exp")) s -= 5;
    const v = id.match(/gemini-(\d+(?:\.\d+)?)/);
    if (v) s += parseFloat(v[1]) * 10;
    return s;
  };
  return Array.from(new Set(validos)).sort((a, b) => nota(b) - nota(a));
}

/** Ordem final de tentativa: o modelo pedido em GEMINI_MODEL primeiro (se houver), depois os descobertos, depois o apelido padrão. */
export function candidatosGemini(preferido: string, descobertos: string[]): string[] {
  return Array.from(new Set([preferido, ...descobertos.slice(0, 4), "gemini-flash-latest"].filter(Boolean)));
}
