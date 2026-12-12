import "server-only";

const GRAPH = "https://graph.facebook.com/v25.0";

/**
 * Envia texto pelo WhatsApp. Com WHATSAPP_SIMULAR=1 só escreve no terminal (para testar sem a Meta).
 * Nunca lança erro: um problema de envio não pode derrubar o processamento.
 */
export async function enviarTexto(para: string, corpo: string): Promise<void> {
  if (process.env.WHATSAPP_SIMULAR === "1") {
    console.log(`[whatsapp simulado] para ${para}:\n${corpo}\n`);
    return;
  }
  const token = process.env.WHATSAPP_TOKEN;
  const idNumero = process.env.WHATSAPP_PHONE_ID;
  if (!token || !idNumero) {
    console.error("[whatsapp] faltam WHATSAPP_TOKEN / WHATSAPP_PHONE_ID; resposta não enviada.");
    return;
  }
  try {
    const r = await fetch(`${GRAPH}/${idNumero}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: para, type: "text", text: { body: corpo, preview_url: false } }),
    });
    if (!r.ok) console.error("[whatsapp] envio falhou:", r.status, (await r.text()).slice(0, 500));
  } catch (e) {
    console.error("[whatsapp] envio falhou:", e instanceof Error ? e.message : e);
  }
}

/** Baixa um áudio recebido (a Meta entrega o arquivo em duas etapas: endereço e depois o conteúdo). */
export async function baixarMidia(idMidia: string): Promise<{ bytes: ArrayBuffer; mime: string } | null> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return null;
  try {
    const meta = await fetch(`${GRAPH}/${idMidia}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!meta.ok) return null;
    const { url, mime_type } = (await meta.json()) as { url?: string; mime_type?: string };
    if (!url) return null;
    const arq = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!arq.ok) return null;
    return { bytes: await arq.arrayBuffer(), mime: mime_type ?? "audio/ogg" };
  } catch {
    return null;
  }
}
