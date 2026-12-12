import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarTudo } from "./paginacao";
import { montarReceber, type AvulsoAberto, type ClinicaBasica, type FechamentoAberto } from "./resumo";

/** Quem ainda deve, de todos os meses: fechamentos não pagos + atendimentos ainda sem fechamento, por clínica. */
export async function carregarAReceber(supabase: SupabaseClient, hoje: string) {
  const [naoPagos, { data: fechs }, { data: clinicas }] = await Promise.all([
    buscarTudo<{ valor: number; fechamento_id: string | null; clinica_id: string }>((a, b) =>
      supabase.from("atendimentos").select("valor, fechamento_id, clinica_id").neq("status_cobranca", "pago").order("id").range(a, b),
    ),
    supabase.from("fechamentos").select("id, clinica_id, mes, status, numero_nf, data_vencimento").neq("status", "pago"),
    supabase.from("clinicas").select("*"),
  ]);

  const totalPorFech = new Map<string, number>();
  const avulsos = new Map<string, AvulsoAberto>();
  for (const a of naoPagos) {
    if (a.fechamento_id) totalPorFech.set(a.fechamento_id, (totalPorFech.get(a.fechamento_id) ?? 0) + Number(a.valor));
    else {
      const g = avulsos.get(a.clinica_id) ?? { clinica_id: a.clinica_id, qtd: 0, total: 0 };
      g.qtd++; g.total += Number(a.valor);
      avulsos.set(a.clinica_id, g);
    }
  }
  const abertos: FechamentoAberto[] = ((fechs ?? []) as Omit<FechamentoAberto, "total">[]).map((f) => ({ ...f, total: totalPorFech.get(f.id) ?? 0 }));
  return montarReceber(abertos, [...avulsos.values()], (clinicas ?? []) as ClinicaBasica[], hoje);
}
