import { brl } from "@/lib/precos";
import type { Caixa } from "@/lib/caixa";
import { percentual } from "@/lib/resumo";

function LinhaValor({ rotulo, valor, negativo, total }: { rotulo: string; valor: string; negativo?: boolean; total?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between text-sm ${total ? "border-t border-slate-200 pt-2 text-base font-bold text-marinho" : ""}`}>
      <span className={negativo ? "text-slate-500" : ""}>{rotulo}</span>
      <span className={`font-semibold ${negativo ? "text-amber-700" : ""}`}>{valor}</span>
    </div>
  );
}

/**
 * Dois quadros lado a lado:
 * - Resultado: o que o trabalho do período rendeu (competência), pago ou não;
 * - Caixa: o dinheiro que de fato entrou e saiu no período (pela data do pagamento).
 * Um serviço feito em dezembro e pago em janeiro conta no resultado de dezembro e no caixa de janeiro.
 */
export function ResultadoCaixa(p: {
  faturado: number; repasse: number; imposto: number; despesas: number; semDespesas?: boolean; lucro: number;
  recebido: number; faltaReceber: number; caixa: Caixa | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card space-y-2">
        <div>
          <h2 className="font-bold text-marinho">Resultado do período</h2>
          <p className="text-xs text-slate-400">O que o trabalho feito neste período rendeu, mesmo que o dinheiro entre só depois.</p>
        </div>
        <LinhaValor rotulo="Faturado" valor={brl(p.faturado)} />
        <LinhaValor rotulo="− Repasse aos laudistas" valor={brl(p.repasse)} negativo />
        <LinhaValor rotulo="− Impostos (estimado)" valor={brl(p.imposto)} negativo />
        <LinhaValor rotulo="− Despesas" valor={p.semDespesas ? "—" : brl(p.despesas)} negativo />
        <LinhaValor rotulo="Lucro previsto" valor={brl(p.lucro)} total />
        <p className="-mt-1 text-right text-xs text-slate-500">
          equivale a <b className={p.lucro < 0 ? "text-red-600" : "text-emerald-700"}>{percentual(p.lucro, p.faturado)}</b> do faturamento
        </p>
        <p className="text-xs text-slate-500">
          Deste faturado, <b className="text-emerald-700">{brl(p.recebido)}</b> já foi recebido e <b className="text-amber-700">{brl(p.faltaReceber)}</b> ainda falta receber.
        </p>
      </section>

      <section className="card space-y-2">
        <div>
          <h2 className="font-bold text-marinho">Caixa do período</h2>
          <p className="text-xs text-slate-400">O dinheiro que de fato entrou e saiu, pela data do pagamento. Serve para saber o saldo real.</p>
        </div>
        {p.caixa === null ? (
          <p className="text-sm text-slate-500">Com filtro de clínica ou laudista o caixa não é calculado.</p>
        ) : p.caixa.semMigracao ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Rode as migrações <code>010_financeiro_caixa.sql</code> e <code>014_numero_e_pagamento.sql</code> no Supabase para ver o caixa.</p>
        ) : (
          <>
            <LinhaValor rotulo="Entrou (pagamentos recebidos)" valor={brl(p.caixa.entrou)} />
            <LinhaValor rotulo="− Repasses já pagos" valor={brl(p.caixa.repassesPagos)} negativo />
            <LinhaValor rotulo="− Despesas já pagas" valor={brl(p.caixa.despesasPagas)} negativo />
            <LinhaValor rotulo="Saldo de caixa" valor={brl(p.caixa.saldo)} total />
            <p className="text-xs text-slate-500">Impostos não entram aqui porque são estimativa. Um serviço feito em dezembro e pago em janeiro conta no <b>resultado</b> de dezembro e no <b>caixa</b> de janeiro.</p>
          </>
        )}
      </section>
    </div>
  );
}
