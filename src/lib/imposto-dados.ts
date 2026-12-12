import type { SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./dados";
import { buscarTudo } from "./paginacao";
import { estimarImposto, type Anexo, type ResultadoImposto } from "./imposto";

/** Estima o imposto do período a partir dos atendimentos já carregados (com `data` e `valor`). */
export async function estimarDoPeriodo(
  supabase: SupabaseClient, config: Config, de: string, ate: string, atendimentos: { data: string; valor: number | string }[],
): Promise<ResultadoImposto> {
  const faturadoPorMes: Record<string, number> = {};
  for (const a of atendimentos) faturadoPorMes[a.data.slice(0, 7)] = (faturadoPorMes[a.data.slice(0, 7)] ?? 0) + Number(a.valor);
  // garante ao menos o mês de início (mesmo sem atendimentos)
  if (Object.keys(faturadoPorMes).length === 0) faturadoPorMes[de.slice(0, 7)] = 0;

  const modo: "simples" | "fixo" = config.imposto_modo === "fixo" ? "fixo" : "simples";
  const base = {
    modo, anexo: (config.simples_anexo === "5" ? "5" : "3") as Anexo, aliquotaFixa: Number(config.aliquota_imposto),
    proLabore: Number(config.pro_labore ?? 0), mediaAnterior: Number(config.faturamento_mensal_anterior ?? 0), faturadoPorMes,
  };
  if (modo === "fixo") return estimarImposto({ ...base, serie: {}, primeiroMes: null });

  // série dos 12 meses anteriores ao período (empresa inteira, sem filtros)
  const [a, m] = de.slice(0, 7).split("-").map(Number);
  const desde = new Date(Date.UTC(a, m - 1 - 12, 1)).toISOString().slice(0, 10);
  const [linhas, { data: primeira }] = await Promise.all([
    buscarTudo((x, y) => supabase.from("atendimentos").select("data, valor").gte("data", desde).lte("data", ate).order("id").range(x, y)),
    supabase.from("atendimentos").select("data").order("data").limit(1),
  ]);
  const serie: Record<string, number> = {};
  for (const l of linhas as { data: string; valor: number }[]) serie[l.data.slice(0, 7)] = (serie[l.data.slice(0, 7)] ?? 0) + Number(l.valor);
  const primeiroMes = primeira?.[0]?.data ? String(primeira[0].data).slice(0, 7) : null;
  return estimarImposto({ ...base, serie, primeiroMes });
}
