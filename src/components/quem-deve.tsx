import Link from "next/link";
import { brl } from "@/lib/precos";
import { dataBR } from "@/lib/dados";
import { COR_FECHAMENTO, nomeMes, STATUS_FECHAMENTO, type StatusFechamento } from "@/lib/fechamento";
import type { LinhaReceber } from "@/lib/resumo";
import { BotaoConfirmar } from "./botao-confirmar";
import { marcarAvulsosPagos, marcarFechamentoPago } from "@/app/(app)/financeiro/acoes";

type Receber = { linhas: LinhaReceber[]; total: number; vencido: number; porClinica: { clinicaId: string; nome: string; total: number; vencido: number }[] };

/** "Quem ainda deve": total em aberto, barras por clínica e (no modo completo) a lista com "Marcar pago" em um clique. */
export function QuemDeve({ receber, completo = false, mes }: { receber: Receber; completo?: boolean; mes?: string }) {
  const maior = receber.porClinica[0]?.total ?? 0;
  const barras = completo ? receber.porClinica : receber.porClinica.slice(0, 5);
  return (
    <section className="card space-y-4 p-0">
      <div className="flex flex-wrap items-end justify-between gap-3 p-4 pb-0">
        <div>
          <h2 className="font-bold text-marinho">Quem ainda deve</h2>
          <p className="text-xs text-slate-400">Todos os meses: fechamentos não pagos e atendimentos ainda não fechados.</p>
        </div>
        <div className="text-right">
          <div className="rotulo">Em aberto</div>
          <div className="text-2xl font-bold text-amber-700">{brl(receber.total)}</div>
          {receber.vencido > 0 && <div className="text-xs font-semibold text-red-600">{brl(receber.vencido)} vencido</div>}
        </div>
      </div>

      {barras.length > 0 && (
        <ul className="space-y-2 px-4">
          {barras.map((g) => (
            <li key={g.clinicaId} className="grid grid-cols-[8rem_1fr_6.5rem] items-center gap-3 text-sm">
              <Link href={`/clinicas/${g.clinicaId}${mes ? `?mes=${mes}` : ""}`} className="truncate text-slate-700 hover:underline">{g.nome}</Link>
              <span className="h-2 overflow-hidden rounded-full bg-slate-100">
                <span className={`block h-full rounded-full ${g.vencido > 0 ? "bg-red-400" : "bg-amber-400"}`} style={{ width: `${maior ? (g.total / maior) * 100 : 0}%` }} />
              </span>
              <span className="text-right font-semibold">{brl(g.total)}</span>
            </li>
          ))}
        </ul>
      )}
      {receber.linhas.length === 0 && <p className="px-4 pb-4 text-center text-sm text-slate-400">Ninguém está devendo. 🎉</p>}
      {!completo && receber.porClinica.length > 5 && (
        <p className="px-4 text-xs text-slate-400">+ {receber.porClinica.length - 5} clínica(s). <Link href="/financeiro" className="text-turquesa hover:underline">Ver todas</Link></p>
      )}

      {completo && receber.linhas.length > 0 && (
        <div className="overflow-x-auto border-t border-slate-100">
          <table className="tabela">
            <thead><tr><th>Clínica</th><th>Referente a</th><th>Situação</th><th>Vencimento</th><th className="text-right">Valor</th><th /></tr></thead>
            <tbody>
              {receber.linhas.map((l) => (
                <tr key={l.chave}>
                  <td>
                    <Link href={`/clinicas/${l.clinicaId}`} className="font-medium text-marinho hover:underline">{l.clinica}</Link>
                    {l.condicao && <div className="text-xs text-slate-400">{l.condicao}</div>}
                  </td>
                  <td>{l.tipo === "fechamento" && l.mes ? nomeMes(l.mes) : `${l.qtd} atendimento(s) não fechado(s)`}</td>
                  <td>
                    {l.tipo === "fechamento" && l.status
                      ? <span className={`selo ${COR_FECHAMENTO[l.status as StatusFechamento]}`}>{STATUS_FECHAMENTO[l.status as StatusFechamento]}</span>
                      : <span className="selo bg-amber-100 text-amber-800">Em aberto</span>}
                  </td>
                  <td className={l.vencido ? "font-semibold text-red-600" : ""}>{l.vencimento ? `${dataBR(l.vencimento)}${l.vencido ? " (vencido)" : ""}` : "—"}</td>
                  <td className="text-right font-semibold">{brl(l.total)}</td>
                  <td className="whitespace-nowrap text-right">
                    {l.tipo === "fechamento" && l.fechamentoId ? (
                      l.temNF ? (
                        <form action={marcarFechamentoPago} className="inline">
                          <input type="hidden" name="id" value={l.fechamentoId} />
                          <button className="btn-primario !px-3 !py-1" title="Marca como pago hoje, pelo valor total">Marcar pago</button>
                        </form>
                      ) : (
                        <Link href={`/fechamentos/${l.fechamentoId}`} className="btn-secundario !px-3 !py-1" title="Para marcar como pago, informe o número da nota fiscal">Informar NF</Link>
                      )
                    ) : (
                      <form action={marcarAvulsosPagos} className="inline">
                        <input type="hidden" name="clinica_id" value={l.clinicaId} />
                        <BotaoConfirmar rotulo="Marcar pago" mensagem={`Marcar os ${l.qtd} como pagos hoje?`} />
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
