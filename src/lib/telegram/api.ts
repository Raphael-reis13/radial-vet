import "server-only";
import type { Botao } from "@/lib/whatsapp/fluxo";
import { mimeDoCaminho } from "./puro.ts";

const raiz = () => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
const simulando = () => process.env.TELEGRAM_SIMULAR === "1";

async function chamar(metodo: string, corpo: Record<string, unknown>): Promise<Response | null> {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.error("[telegram] falta TELEGRAM_BOT_TOKEN.");
    return null;
  }
  try {
    return await fetch(`${raiz()}/${metodo}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
  } catch (e) {
    console.error(`[telegram] ${metodo} falhou:`, e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Envia texto (com botões opcionais). Com TELEGRAM_SIMULAR=1 só escreve no terminal.
 * Nunca lança erro. Se o Telegram recusar a formatação (nome com _ ou *), reenvia como texto simples.
 */
export async function enviarTexto(chatId: number, texto: string, botoes?: Botao[][]): Promise<void> {
  if (simulando()) {
    const bt = botoes?.length ? "\n[botões: " + botoes.flat().map((b) => `${b.texto} → ${b.dado}`).join(" | ") + "]" : "";
    console.log(`[telegram simulado] para ${chatId}:\n${texto}${bt}\n`);
    return;
  }
  const reply_markup = botoes?.length
    ? { inline_keyboard: botoes.map((l) => l.map((b) => ({ text: b.texto, callback_data: b.dado }))) }
    : undefined;
  const r = await chamar("sendMessage", { chat_id: chatId, text: texto, parse_mode: "Markdown", reply_markup });
  if (r && !r.ok) {
    const erro = (await r.text()).slice(0, 300);
    if (r.status === 400 && /parse entities/i.test(erro)) {
      await chamar("sendMessage", { chat_id: chatId, text: texto.replace(/[*_`]/g, ""), reply_markup });
    } else {
      console.error("[telegram] envio falhou:", r.status, erro);
    }
  }
}

/** Envia um arquivo (ex.: PDF) como documento do chat. Devolve false se não conseguiu. */
export async function enviarDocumento(chatId: number, bytes: Uint8Array, nome: string, legenda?: string): Promise<boolean> {
  if (simulando()) {
    console.log(`[telegram simulado] documento para ${chatId}: ${nome} (${bytes.length} bytes)${legenda ? "\n" + legenda : ""}\n`);
    return true;
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  try {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    if (legenda) form.append("caption", legenda.slice(0, 1000));
    form.append("document", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), nome);
    const r = await fetch(`${raiz()}/sendDocument`, { method: "POST", body: form });
    if (!r.ok) console.error("[telegram] envio do documento falhou:", r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error("[telegram] sendDocument falhou:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Tira o "relógio" do botão apertado. */
export async function responderBotao(idCallback: string): Promise<void> {
  if (simulando()) return;
  await chamar("answerCallbackQuery", { callback_query_id: idCallback });
}

/** Remove os botões de uma mensagem (para não apertar duas vezes). */
export async function removerBotoes(chatId: number, idMensagem: number): Promise<void> {
  if (simulando()) return;
  await chamar("editMessageReplyMarkup", { chat_id: chatId, message_id: idMensagem, reply_markup: { inline_keyboard: [] } });
}

/** Baixa um arquivo de voz/áudio (o Telegram entrega em duas etapas: caminho e depois o conteúdo). */
export async function baixarArquivo(fileId: string, mimeInformado?: string): Promise<{ bytes: ArrayBuffer; mime: string } | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`${raiz()}/getFile?file_id=${encodeURIComponent(fileId)}`);
    if (!r.ok) return null;
    const { result } = (await r.json()) as { result?: { file_path?: string } };
    if (!result?.file_path) return null;
    const arq = await fetch(`https://api.telegram.org/file/bot${token}/${result.file_path}`);
    if (!arq.ok) return null;
    return { bytes: await arq.arrayBuffer(), mime: mimeDoCaminho(result.file_path, mimeInformado || "audio/ogg") };
  } catch {
    return null;
  }
}
