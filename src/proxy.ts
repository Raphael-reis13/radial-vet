import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Roda antes de cada página: renova a sessão e manda para /login quem não estiver logado.
export async function proxy(request: NextRequest) {
  // Os webhooks do WhatsApp (Meta) e do Telegram são chamados sem login: cada rota confere a própria assinatura/segredo.
  if (request.nextUrl.pathname.startsWith("/api/whatsapp") || request.nextUrl.pathname.startsWith("/api/telegram")) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // ainda não configurado: o layout mostra o aviso

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims confere o login localmente (rápido); renova o token quando vence.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  const publica = request.nextUrl.pathname.startsWith("/login");
  // O cookie rv_demo (que escolhe o schema da demonstração) sempre acompanha o tipo de login:
  // visitante anônimo = demo; usuário de verdade = dados reais. Assim um nunca enxerga os dados do outro.
  const anonimo = (user as { is_anonymous?: boolean } | null)?.is_anonymous === true;
  const emDemo = request.cookies.get("rv_demo")?.value === "1";
  if (user && anonimo !== emDemo) {
    const volta = NextResponse.redirect(request.nextUrl.clone());
    response.cookies.getAll().forEach((c) => volta.cookies.set(c));
    if (anonimo) volta.cookies.set("rv_demo", "1", { path: "/", sameSite: "lax" });
    else volta.cookies.delete("rv_demo");
    return volta;
  }
  if (!user && !publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  if (user && publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.png|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
