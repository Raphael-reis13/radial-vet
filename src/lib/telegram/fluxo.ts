import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { conversar, textoAjuda, type Canal, type Entrada } from "@/lib/whatsapp/fluxo";
import { baixarArquivo, enviarDocumento, enviarTexto, removerBotoes, responderBotao } from "./api";
import { extrairCodigo, limparComando } from "./puro.ts";

/** Quantos Telegrams (celulares) podem lançar em nome do mesmo perfil. */
const MAX_TELEGRAMS_POR_PERFIL = 5;

type Usuario = { id: number; username?: string; first_name?: string; last_name?: string };
type ArquivoVoz = { file_id: string; mime_type?: string };

/** Pedaço do "update" do Telegram que interessa (https://core.telegram.org/bots/api#update). */
export type Atualizacao = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: string };
    from?: Usuario;
    text?: string;
    voice?: ArquivoVoz;
    audio?: ArquivoVoz;
  };
  callback_query?: {
    id: string;
    data?: string;
    from: Usuario;
    message?: { message_id: number; chat: { id: number; type: string } };
  };
};

/** Ponto de entrada do webhook do Telegram. Nunca lança erro. */
export async function processarAtualizacao(u: Atualizacao): Promise<void> {
  try {
    await processar(u);
  } catch (e) {
    console.error("[telegram] erro ao processar:", e instanceof Error ? e.stack ?? e.message : e);
    const id = u.message?.chat.id ?? u.callback_query?.message?.chat.id;
    if (id) await enviarTexto(id, "Não consegui processar sua mensagem agora. Tente de novo em instantes ou lance pelo sistema.");
  }
}

async function processar(u: Atualizacao): Promise<void> {
  const msg = u.message;
  const cb = u.callback_query;
  const chatId = msg?.chat.id ?? cb?.message?.chat.id;
  const chatTipo = msg?.chat.type ?? cb?.message?.chat.type;
  const de = msg?.from ?? cb?.from;
  if (!chatId || !de) return;
  if (chatTipo !== "private") return; // grupos e canais: ignora (o bot é só conversa privada)

  const db = criarClienteAdmin();

  // O Telegram reenvia se o webhook demorar: só processa cada atualização uma vez.
  const { error: dup } = await db.from("whatsapp_mensagens").insert({ id: `tg:${u.update_id}` });
  if (dup) {
    if (dup.code === "23505") return;
    throw new Error("whatsapp_mensagens: " + dup.message + " (a migração 005 foi rodada?)");
  }

  // Botão apertado: confirma o clique, tira os botões e trata o dado como se fosse uma mensagem de texto.
  let entrada: Entrada;
  let idVoz: ArquivoVoz | undefined;
  if (cb) {
    await responderBotao(cb.id);
    if (cb.message) await removerBotoes(chatId, cb.message.message_id);
    entrada = { tipo: "text", texto: cb.data ?? "" };
  } else if (msg?.voice || msg?.audio) {
    idVoz = msg.voice ?? msg.audio;
    entrada = { tipo: "audio" };
  } else if (msg?.text !== undefined) {
    entrada = { tipo: "text", texto: limparComando(msg.text) };
  } else {
    entrada = { tipo: "outro" };
  }

  const { data: vinculo } = await db.from("telegram_vinculos").select("usuario_id").eq("chat_id", chatId).maybeSingle();

  if (!vinculo) {
    await tratarSemVinculo(db, chatId, de, entrada.texto ?? "");
    return;
  }
  const usuarioId = vinculo.usuario_id as string;
  const { data: perfil } = await db.from("perfis").select("ativo").eq("id", usuarioId).maybeSingle();
  if (!perfil?.ativo) {
    await enviarTexto(chatId, "Seu usuário está desativado no Radial Vet. Fale com o administrador.");
    return;
  }

  // "/start CODIGO" de quem já está vinculado vira só a ajuda (senão iria para a IA).
  if (entrada.texto && /^\/start\b/i.test(entrada.texto)) entrada = { tipo: "text", texto: "/ajuda" };

  const canal: Canal = {
    origem: "telegram",
    chave: `tg:${chatId}`,
    usuarioId,
    enviar: (texto, botoes) => enviarTexto(chatId, texto, botoes),
    enviarArquivo: (bytes, nome, legenda) => enviarDocumento(chatId, bytes, nome, legenda),
    baixarAudio: () => (idVoz ? baixarArquivo(idVoz.file_id, idVoz.mime_type) : Promise.resolve(null)),
  };
  await conversar(db, canal, entrada);
  return;
}

/** Chat que ainda não está vinculado: só aceita o código gerado no perfil; o resto recebe instruções. */
async function tratarSemVinculo(db: SupabaseClient, chatId: number, de: Usuario, texto: string) {
  const codigo = extrairCodigo(texto);
  if (!codigo) {
    await enviarTexto(chatId, [
      "👋 Este Telegram ainda não está vinculado ao *Radial Vet*.",
      "",
      "1. No sistema, abra *Meu perfil* → *Automação Telegram* → *Gerar código de vínculo*.",
      "2. Mande o código aqui (ou toque no link que o sistema mostra).",
    ].join("\n"));
    return;
  }

  const { data: c } = await db.from("telegram_codigos").select("usuario_id, expira_em").eq("codigo", codigo).maybeSingle();
  if (!c || new Date(c.expira_em as string).getTime() < Date.now()) {
    await enviarTexto(chatId, "Código inválido ou vencido. Gere um novo em *Meu perfil* → *Automação Telegram*.");
    return;
  }
  const usuarioId = c.usuario_id as string;
  const { data: perfil } = await db.from("perfis").select("nome, ativo").eq("id", usuarioId).maybeSingle();
  if (!perfil?.ativo) {
    await enviarTexto(chatId, "Esse usuário está desativado no Radial Vet. Fale com o administrador.");
    return;
  }

  // Um perfil pode ter até 5 Telegrams (cada pessoa no seu celular); cada chat pertence a um único perfil.
  await db.from("telegram_vinculos").delete().eq("chat_id", chatId);
  const { count } = await db.from("telegram_vinculos").select("id", { count: "exact", head: true }).eq("usuario_id", usuarioId);
  if ((count ?? 0) >= MAX_TELEGRAMS_POR_PERFIL) {
    await enviarTexto(chatId, `Este perfil já tem ${MAX_TELEGRAMS_POR_PERFIL} Telegrams vinculados. Em *Meu perfil* → *Automação Telegram*, desvincule um deles e gere um novo código.`);
    return;
  }
  const nome = [de.first_name, de.last_name].filter(Boolean).join(" ") || null;
  const { error } = await db.from("telegram_vinculos").insert({ usuario_id: usuarioId, chat_id: chatId, username: de.username ?? null, nome });
  if (error) throw new Error("telegram_vinculos: " + error.message + " (a migração 013 foi rodada?)");
  await db.from("telegram_codigos").delete().eq("usuario_id", usuarioId);

  await enviarTexto(chatId, `✅ Vinculado! Olá, *${(perfil.nome as string) || "tudo certo"}*.\n\n` + textoAjuda("telegram"));
}
