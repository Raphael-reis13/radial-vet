// Cadastra (ou consulta/remove) o webhook do bot do Telegram e os comandos do menu.
// Uso:
//   node scripts/telegram-webhook.mjs https://SEU-DOMINIO.vercel.app/api/telegram   (cadastra)
//   node scripts/telegram-webhook.mjs info                                        (mostra o estado atual)
//   node scripts/telegram-webhook.mjs remover                                     (desliga o webhook)
// Lê TELEGRAM_BOT_TOKEN e TELEGRAM_WEBHOOK_SECRET do .env.local (nunca cole esses valores no chat).
import { readFileSync } from "node:fs";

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
const token = env.TELEGRAM_BOT_TOKEN;
const segredo = env.TELEGRAM_WEBHOOK_SECRET;
const alvo = process.argv[2];
if (!token || !alvo) {
  console.error("Uso: node scripts/telegram-webhook.mjs <https://dominio/api/telegram | info | remover>\nFalta TELEGRAM_BOT_TOKEN no .env.local, ou o argumento.");
  process.exit(1);
}

const api = async (metodo, corpo) => {
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo ?? {}),
  });
  return r.json();
};

if (alvo === "info") {
  const { result } = await api("getWebhookInfo");
  console.log({ url: result?.url, pendentes: result?.pending_update_count, ultimo_erro: result?.last_error_message });
} else if (alvo === "remover") {
  console.log(await api("deleteWebhook"));
} else {
  if (!alvo.startsWith("https://")) { console.error("O endereço precisa ser https."); process.exit(1); }
  if (!segredo || !/^[A-Za-z0-9_-]{16,256}$/.test(segredo)) {
    console.error("TELEGRAM_WEBHOOK_SECRET ausente ou inválido: use 16+ caracteres só com letras, números, _ e -.");
    process.exit(1);
  }
  console.log("webhook:", await api("setWebhook", { url: alvo, secret_token: segredo, allowed_updates: ["message", "callback_query"], drop_pending_updates: true }));
  console.log("comandos:", await api("setMyCommands", { commands: [
    { command: "resumo", description: "Resumo financeiro de hoje" },
    { command: "mes", description: "Resumo financeiro do mês" },
    { command: "despesas", description: "Despesas do mês por categoria" },
    { command: "desfazer", description: "Apaga o último lançamento feito por aqui" },
    { command: "cancelar", description: "Cancela o lançamento em andamento" },
    { command: "ajuda", description: "Como usar o bot" },
  ] }));
}
