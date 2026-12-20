import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarTudo } from "./paginacao";
import { totaisDespesas } from "./despesas";
import { arred, saldoCaixa } from "./resumo";

export type Caixa = { entrou: number; repassesPagos: number; despesasPagas: number; saldo: number; semMigracao: boolean };

/**
 * Caixa do período: o dinheiro que realmente entrou e saiu, pela DATA DO PAGAMENTO (não pela data do atendimento).
 * - entrou: fechamentos pagos no período + atendimentos pagos individualmente no período (mesmo dentro de um fechamento);
 * - saiu: repasses a laudistas marcados como pagos no período + despesas marcadas como pagas (pela data da despesa).
 * Se as migrações 010 e 014 ainda não foram rodadas, devolve zeros e `semMigracao: true`.
 */
export async function carregarCaixa(supabase: SupabaseClient, de: string, ate: string): Promise<Caixa> {
  try {
    const [fechPagos, avulsos, repasses, desp] = await Promise.all([
      buscarTudo<{ valor_pago: number | null }>((a, b) =>
        supabase.from("fechamentos").select("id, valor_pago").eq("status", "pago").gte("data_pagamento", de).lte("data_pagamento", ate).order("id").range(a, b),
      ),
      buscarTudo<{ valor: number }>((a, b) =>
        // pagos um a um (com ou sem fechamento). Os quitados junto com o fechamento já entram pelo valor pago dele.
        supabase.from("atendimentos").select("id, valor").eq("pago_via_fechamento", false).eq("status_cobranca", "pago")
          .or(`and(data_pagamento.gte.${de},data_pagamento.lte.${ate}),and(data_pagamento.is.null,data.gte.${de},data.lte.${ate})`)
          .order("id").range(a, b),
      ),
      buscarTudo<{ total: number }>((a, b) =>
        supabase.from("fechamentos_laudista").select("id, total").eq("pago", true).gte("data_pagamento", de).lte("data_pagamento", ate).order("id").range(a, b),
      ),
      totaisDespesas(supabase, de, ate),
    ]);
    const entrou = arred(fechPagos.reduce((s, f) => s + Number(f.valor_pago ?? 0), 0) + avulsos.reduce((s, a) => s + Number(a.valor), 0));
    const repassesPagos = arred(repasses.reduce((s, r) => s + Number(r.total), 0));
    const despesasPagas = arred(desp.pagas);
    return { entrou, repassesPagos, despesasPagas, saldo: saldoCaixa({ entrou, repassesPagos, despesasPagas }), semMigracao: false };
  } catch {
    return { entrou: 0, repassesPagos: 0, despesasPagas: 0, saldo: 0, semMigracao: true };
  }
}
