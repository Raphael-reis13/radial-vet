import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dimensoesImagem } from "./imagem";
import { criarClienteServidor } from "./supabase/server";

export type Logo = { tipo: "png" | "jpg"; bytes: Buffer; atualizadoEm: string; largura: number; altura: number };

/** Só diz se existe logo e quando mudou (leve: não traz a imagem). Usado no menu. */
export const infoLogo = cache(async (): Promise<{ atualizadoEm: string } | null> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("empresa_logo").select("atualizado_em").eq("id", 1).maybeSingle();
  return data ? { atualizadoEm: data.atualizado_em as string } : null;
});

/** Logo completa, para PDF, Excel e para servir a imagem. Null = a empresa ainda não enviou logo. */
export async function carregarLogo(db?: SupabaseClient): Promise<Logo | null> {
  const supabase = db ?? (await criarClienteServidor());
  const { data } = await supabase.from("empresa_logo").select("tipo, dados, atualizado_em").eq("id", 1).maybeSingle();
  if (!data) return null;
  const bytes = Buffer.from(data.dados as string, "base64");
  const dim = dimensoesImagem(bytes);
  if (!dim) return null;
  return { tipo: dim.tipo, bytes, atualizadoEm: data.atualizado_em as string, largura: dim.largura, altura: dim.altura };
}
