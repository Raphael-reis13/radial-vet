import type { SupabaseClient } from "@supabase/supabase-js";

/** Contas que já receberam pagamentos (sugestões ao registrar um novo). Sem a migração 014, devolve lista vazia. */
export async function contasUsadas(supabase: SupabaseClient): Promise<string[]> {
  try {
    const { data } = await supabase.from("atendimentos").select("conta_recebimento")
      .not("conta_recebimento", "is", null).order("atualizado_em", { ascending: false }).limit(300);
    return [...new Set((data ?? []).map((x) => String(x.conta_recebimento)).filter(Boolean))].slice(0, 15);
  } catch {
    return [];
  }
}
