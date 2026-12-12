import { after, NextResponse, type NextRequest } from "next/server";
import { assinaturaValida } from "@/lib/whatsapp/assinatura";
import { processarMensagem, type MensagemRecebida } from "@/lib/whatsapp/fluxo";

// Endereço que a Meta chama (webhook). Cadastre em: developers.facebook.com > seu app > WhatsApp > Configuração > Webhook.

/** Verificação feita pela Meta ao cadastrar o webhook. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const esperado = process.env.WHATSAPP_VERIFY_TOKEN;
  if (esperado && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === esperado) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

type Carga = {
  entry?: { changes?: { value?: { messages?: { id: string; from: string; type: string; text?: { body?: string }; audio?: { id?: string } }[] } }[] }[];
};

/** Mensagens recebidas. Responde 200 logo (a Meta reenvia se demorar) e processa em seguida. */
export async function POST(req: NextRequest) {
  const corpo = await req.text();
  const segredo = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!assinaturaValida(corpo, req.headers.get("x-hub-signature-256"), segredo)) {
    return new NextResponse("Assinatura inválida", { status: 401 });
  }

  let carga: Carga;
  try {
    carga = JSON.parse(corpo) as Carga;
  } catch {
    return new NextResponse("JSON inválido", { status: 400 });
  }

  const mensagens: MensagemRecebida[] = [];
  for (const e of carga.entry ?? [])
    for (const c of e.changes ?? [])
      for (const m of c.value?.messages ?? [])
        mensagens.push({ id: m.id, de: m.from, tipo: m.type, texto: m.text?.body, audioId: m.audio?.id });

  if (mensagens.length) {
    after(async () => {
      // uma de cada vez, na ordem em que chegaram
      for (const m of mensagens) await processarMensagem(m);
    });
  }
  return NextResponse.json({ ok: true });
}
