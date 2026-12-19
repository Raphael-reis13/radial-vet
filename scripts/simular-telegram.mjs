// Simula uma mensagem do Telegram chegando no webhook, SEM precisar do bot de verdade.
// Uso (com o sistema rodando em outro terminal: npm run dev):
//   node scripts/simular-telegram.mjs 111222333 "ABCD2345"                       (vincula com o código do perfil)
//   node scripts/simular-telegram.mjs 111222333 "Vetcenter, Thor, 3 projeções, tórax, laudo Marina"
//   node scripts/simular-telegram.mjs 111222333 "botao:sim"                      (aperta o botão Lançar)
// Antes, no .env.local: TELEGRAM_WEBHOOK_SECRET=qualquer-frase-com-16-ou-mais-letras e TELEGRAM_SIMULAR=1
// (as respostas saem no terminal do "npm run dev" em vez de ir ao Telegram). O 1º argumento é um chat_id inventado.
import { readFileSync } from "node:fs";

const [chat, ...resto] = process.argv.slice(2);
const texto = resto.join(" ");
if (!chat || !texto) {
  console.error('Uso: node scripts/simular-telegram.mjs <chat_id> "<mensagem | botao:dado>"');
  process.exit(1);
}

function lerEnv(arquivo) {
  const env = {};
  try {
    for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/\s+#.*$/, "").replace(/^["']|["']$/g, "");
    }
  } catch {}
  return env;
}
const env = { ...lerEnv(".env.local"), ...process.env };
if (!env.TELEGRAM_WEBHOOK_SECRET) {
  console.error("Falta TELEGRAM_WEBHOOK_SECRET no .env.local.");
  process.exit(1);
}

const chatId = Number(chat);
const de = { id: chatId, username: "teste_simulado", first_name: "Teste" };
const chatObj = { id: chatId, type: "private" };
const updateId = Date.now();
const update = texto.startsWith("botao:")
  ? { update_id: updateId, callback_query: { id: String(updateId), data: texto.slice(6), from: de, message: { message_id: 1, chat: chatObj } } }
  : { update_id: updateId, message: { message_id: updateId, chat: chatObj, from: de, text: texto } };

const url = env.URL_WEBHOOK_TELEGRAM || "http://localhost:3000/api/telegram";
const r = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": env.TELEGRAM_WEBHOOK_SECRET },
  body: JSON.stringify(update),
});
console.log(r.status, await r.text(), "\n(veja a resposta no terminal do npm run dev)");
