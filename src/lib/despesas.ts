import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarTudo } from "./paginacao";

/** Categorias fixas. A equipe pode criar outras (tabela categorias_despesa). */
export const CATEGORIAS_DESPESA = [
  "Financiamento de máquina",
  "Combustível",
  "Manutenção do carro",
  "Material e insumos",
  "Outros",
];

/** Ícone de cada categoria (as criadas pela equipe usam o ícone genérico). */
export function iconeCategoria(nome: string) {
  const mapa: Record<string, string> = {
    "Financiamento de máquina": "🏦",
    "Combustível": "⛽",
    "Manutenção do carro": "🔧",
    "Material e insumos": "🧴",
    "Outros": "📌",
  };
  return mapa[nome] ?? "🏷️";
}

export type Despesa = {
  id: string;
  numero?: number | null;
  data: string;
  categoria: string;
  descricao: string;
  valor: number;
  observacoes: string | null;
  serie_id: string | null;
  pago: boolean;
};

/** Categorias extras criadas pela equipe. Se a tabela ainda não existe (migração 005), devolve vazio. */
export async function carregarCategoriasExtras(supabase: SupabaseClient): Promise<string[]> {
  try {
    const { data, error } = await supabase.from("categorias_despesa").select("nome").order("nome");
    if (error || !data) return [];
    return data.map((c) => c.nome as string);
  } catch {
    return [];
  }
}

/** Soma das despesas no período e quanto delas já está marcado como pago. Sem a tabela (migração 003), devolve zeros. */
export async function totaisDespesas(supabase: SupabaseClient, de: string, ate: string): Promise<{ total: number; pagas: number }> {
  try {
    const lista = await buscarTudo<{ valor: number; pago?: boolean }>((a, b) =>
      supabase.from("despesas").select("*").gte("data", de).lte("data", ate).order("id").range(a, b),
    );
    return {
      total: lista.reduce((s, d) => s + Number(d.valor), 0),
      pagas: lista.filter((d) => d.pago).reduce((s, d) => s + Number(d.valor), 0),
    };
  } catch {
    return { total: 0, pagas: 0 };
  }
}

/** Compatível com o uso antigo: só o total. */
export async function totalDespesas(supabase: SupabaseClient, de: string, ate: string): Promise<number> {
  return (await totaisDespesas(supabase, de, ate)).total;
}
