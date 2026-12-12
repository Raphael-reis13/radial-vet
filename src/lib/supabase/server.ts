import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const supabaseConfigurado = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Na demonstração (cookie rv_demo, que o proxy.ts liga só para visitantes anônimos) usa o schema "demo",
 * onde cada visitante tem os próprios dados fictícios. Os dados reais ficam no schema "public".
 */
export async function criarClienteServidor(opcoes?: { demo?: boolean }) {
  const cookieStore = await cookies();
  const demo = opcoes?.demo ?? cookieStore.get("rv_demo")?.value === "1";
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      db: { schema: (demo ? "demo" : "public") as "public" },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Chamado de um Server Component: o proxy.ts já renova a sessão.
          }
        },
      },
    },
  );
}
