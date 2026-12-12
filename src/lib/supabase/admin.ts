import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com a chave service role: ignora a segurança por linha (RLS). Usar SÓ no servidor e só
 * onde não há usuário logado (webhook do WhatsApp). A chave fica em .env.local / Vercel, nunca no navegador.
 */
export function criarClienteAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY.");
  return createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}
