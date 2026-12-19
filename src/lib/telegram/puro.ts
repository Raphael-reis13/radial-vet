import { randomInt, timingSafeEqual } from "node:crypto";

// Funções sem acesso a rede nem banco (testadas em puro.test.ts).

/** Sem 0/O, 1/I/L, para não confundir ao digitar. */
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const TAMANHO_CODIGO = 8;
export const VALIDADE_CODIGO_MIN = 15;

export function gerarCodigo(): string {
  let c = "";
  for (let i = 0; i < TAMANHO_CODIGO; i++) c += ALFABETO[randomInt(ALFABETO.length)];
  return c;
}

/**
 * Acha o código de vínculo numa mensagem: "/start ABCD2345" (link do botão), "/vincular ABCD2345" ou só "abcd 2345".
 * Devolve null se não parecer um código.
 */
export function extrairCodigo(texto: string): string | null {
  const t = texto.trim().replace(/^\/(start|vincular)(@\w+)?\s*/i, "").replace(/[\s-]/g, "").toUpperCase();
  if (t.length !== TAMANHO_CODIGO) return null;
  return [...t].every((ch) => ALFABETO.includes(ch)) ? t : null;
}

/** Compara o segredo do webhook (cabeçalho X-Telegram-Bot-Api-Secret-Token) sem vazar tempo de resposta. */
export function segredoValido(recebido: string | null, esperado: string | undefined): boolean {
  if (!recebido || !esperado) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "/resumo@MeuBot" → "/resumo" (em grupos o Telegram acrescenta o nome do bot). */
export const limparComando = (texto: string) => texto.replace(/^(\/\w+)@\w+/, "$1");

/** Tipo de arquivo de áudio pelo caminho devolvido pelo Telegram. */
export function mimeDoCaminho(caminho: string, padrao = "audio/ogg"): string {
  const ext = caminho.split(".").pop()?.toLowerCase();
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "m4a" || ext === "mp4") return "audio/mp4";
  if (ext === "wav") return "audio/wav";
  if (ext === "oga" || ext === "ogg" || ext === "opus") return "audio/ogg";
  return padrao;
}
