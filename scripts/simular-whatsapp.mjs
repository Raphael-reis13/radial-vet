// Simula uma mensagem de WhatsApp chegando no webhook, SEM precisar da Meta.
// Uso (com o sistema rodando em outro terminal: npm run dev):
//   node scripts/simular-whatsapp.mjs 5531999999999 "Vetcenter, Thor, 3 projeções, tórax, laudo Marina"
// Antes: no .env.local coloque WHATSAPP_APP_SECRET=qualquer-coisa e WHATSAPP_SIMULAR=1 (as respostas saem
// no terminal do "npm run dev" em vez de ir para a Meta) e autorize o número em Ajustes.
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const [numero, ...resto] = process.argv.slice(2);
const texto = resto.join(" ");
if (!numero || !texto) {
  console.error('Uso: node scripts/simular-whatsapp.mjs <numero com 55> "<mensagem>"');
  process.exit(1);
}

function lerEnv(arquivo) {
  const env = {};
  try {
    for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
  return env;
}
const env = { ...lerEnv(".env.local"), ...process.env };
const segredo = env.WHATSAPP_APP_SECRET;
if (!segredo) {
  console.error("Falta WHATSAPP_APP_SECRET no .env.local.");
  process.exit(1);
}

const corpo = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [{ id: "simulado", changes: [{ field: "messages", value: { messaging_product: "whatsapp",
    messages: [{ id: "wamid.SIM." + randomUUID(), from: numero, type: "text", text: { body: texto } }] } }] }],
});
const assinatura = "sha256=" + createHmac("sha256", segredo).update(corpo).digest("hex");
const url = env.URL_WEBHOOK || "http://localhost:3000/api/whatsapp";
const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": assinatura }, body: corpo });
console.log(r.status, await r.text(), "\n(veja a resposta no terminal do npm run dev)");
