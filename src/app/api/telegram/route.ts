import { after, NextResponse, type NextRequest } from "next/server";
import { segredoValido } from "@/lib/telegram/puro";
import { processarAtualizacao, type Atualizacao } from "@/lib/telegram/fluxo";

// Endereço que o Telegram chama (webhook). Cadastre com: node scripts/telegram-webhook.mjs https://SEU-DOMINIO/api/telegram

/** Mensagens e botões. Responde 200 logo (o Telegram reenvia se demorar) e processa em seguida. */
export async function POST(req: NextRequest) {
  // O Telegram devolve o "secret_token" informado no cadastro do webhook neste cabeçalho.
  if (!segredoValido(req.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  let u: Atualizacao;
  try {
    u = (await req.json()) as Atualizacao;
  } catch {
    return new NextResponse("JSON inválido", { status: 400 });
  }
  if (typeof u?.update_id !== "number") return NextResponse.json({ ok: true });

  after(async () => {
    await processarAtualizacao(u);
  });
  return NextResponse.json({ ok: true });
}
