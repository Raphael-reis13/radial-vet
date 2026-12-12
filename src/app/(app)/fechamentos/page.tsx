import Link from "next/link";
import { SeletorMes } from "@/components/calendario";
import { brl } from "@/lib/precos";
import { exigirUsuario, hojeISO, intervaloMes } from "@/lib/dados";
import { COR_FECHAMENTO, mesValido, nomeMes, STATUS_FECHAMENTO, type Fechamento } from "@/lib/fechamento";
import { buscarTudo } from "@/lib/paginacao";
import { carregarRepasses } from "@/lib/repasse";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { dataBR } from "@/lib/dados";
import { desfazerPagoLaudista, fecharClinica, fecharLaudistas, fecharTodas, pagarLaudista, reabrirLaudista } from "./acoes";

type Linha = { clinica_id: string; valor: number; projecoes: number; fechamento_id: string | null };

export default async function Fechamentos({ searchParams }: { searchParams: Promise<{ mes?: string; erro?: string }> }) {
  const { mes: mesParam, erro } = await searchParams;
  const mes = mesValido(mesParam) ? mesParam : hojeISO().slice(0, 7);
  const { inicio, fim } = intervaloMes(mes);
  const { supabase } = await exigirUsuario();

  const [atendimentos, { data: fechs }, { data: clinicas }, { data: fechLaud }] = await Promise.all([
    buscarTudo((de, ate) =>
      supabase.from("atendimentos").select("clinica_id, valor, projecoes, fechamento_id").gte("data", inicio).lte("data", fim).order("id").range(de, ate),
    ),
    supabase.from("fechamentos").select("*").eq("mes", mes),
    supabase.from("clinicas").select("id, nome").order("nome"),
    supabase.from("fechamentos_laudista").select("*").eq("mes", mes),
  ]);
  const fechLaudPor = new Map(((fechLaud ?? []) as { laudista_id: string; qtd: number; total: number; pago?: boolean; data_pagamento?: string | null }[]).map((f) => [f.laudista_id, f]));

  const repasse = await carregarRepasses(inicio, fim);
  const totalRepasse = repasse.grupos.reduce((s, g) => s + g.total, 0);
  const periodoQuery = `de=${inicio}&ate=${fim}`;

  const porClinica = new Map<string, { qtd: number; proj: number; valor: number; abertos: number }>();
  for (const a of atendimentos as Linha[]) {
    const g = porClinica.get(a.clinica_id) ?? { qtd: 0, proj: 0, valor: 0, abertos: 0 };
    g.qtd++; g.proj += a.projecoes; g.valor += Number(a.valor);
    if (!a.fechamento_id) g.abertos++;
    porClinica.set(a.clinica_id, g);
  }
  const fechPorClinica = new Map(((fechs ?? []) as Fechamento[]).map((f) => [f.clinica_id, f]));
  const linhas = (clinicas ?? []).filter((c) => porClinica.has(c.id) || fechPorClinica.has(c.id));
  const total = [...porClinica.values()].reduce((s, g) => s + g.valor, 0);
  const totalAbertos = [...porClinica.values()].reduce((s, g) => s + g.abertos, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-marinho">Fechamento do mês</h1>
          <p className="text-sm text-slate-500">{nomeMes(mes)}</p>
        </div>
        <SeletorMes valor={mes} auto />
      </div>

      {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {totalAbertos > 0 && (
          <form action={fecharTodas}>
            <input type="hidden" name="mes" value={mes} />
            <button className="btn-primario">Fechar todas as clínicas ({totalAbertos} atend. em aberto)</button>
          </form>
        )}
        {repasse.grupos.length > 0 && (
          <form action={fecharLaudistas}>
            <input type="hidden" name="mes" value={mes} />
            <button className="btn-secundario">Fechar todos os laudistas</button>
          </form>
        )}
        <Link href={`/fechamentos/cobranca?mes=${mes}`} className="btn-secundario">Cobrança por clínica</Link>
        <a href={`/fechamentos/excel-mes?mes=${mes}`} className="btn-secundario">⬇ Excel geral do mês</a>
        <a href={`/fechamentos/repasse/excel?${periodoQuery}`} className="btn-secundario">⬇ Excel de repasses (laudistas)</a>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><div className="rotulo">Atendimentos</div><div className="text-xl font-bold">{atendimentos.length}</div><div className="text-xs text-slate-400">{linhas.length} clínica(s)</div></div>
        <div className="card border-l-4 border-l-emerald-400"><div className="rotulo">Faturado às clínicas</div><div className="text-xl font-bold text-marinho">{brl(total)}</div><div className="text-xs text-slate-400">cobrado no mês (pago ou não)</div></div>
        <div className="card border-l-4 border-l-amber-400"><div className="rotulo">Repasse aos laudistas</div><div className="text-xl font-bold text-amber-700">{brl(totalRepasse)}</div><div className="text-xs text-slate-400">{repasse.grupos.length} laudista(s) · {[...fechLaudPor.values()].filter((f) => f.pago).length} já pago(s)</div></div>
        <div className="card"><div className="rotulo">Fica com a empresa</div><div className="text-xl font-bold">{brl(total - totalRepasse)}</div><div className="text-xs text-slate-400">faturado − repasses, antes de impostos e despesas</div></div>
      </div>

      <div className="space-y-4">
      <section className="space-y-2">
        <h2 className="font-bold text-marinho">Clínicas · a receber</h2>
      {linhas.length === 0 ? (
        <div className="card text-center text-slate-500">Nenhum atendimento em {nomeMes(mes)}.</div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="tabela">
            <thead>
              <tr><th>Clínica</th><th className="text-center">Atendimentos</th><th className="text-center">Projeções</th><th className="text-center">Total</th><th>Situação</th><th /></tr>
            </thead>
            <tbody>
              {linhas.map((c) => {
                const g = porClinica.get(c.id) ?? { qtd: 0, proj: 0, valor: 0, abertos: 0 };
                const f = fechPorClinica.get(c.id);
                return (
                  <LinhaClicavel key={c.id} href={f ? `/fechamentos/${f.id}` : undefined} className="hover:bg-slate-50">
                    <td className="font-medium">{c.nome}</td>
                    <td className="text-center">{g.qtd}</td>
                    <td className="text-center">{g.proj}</td>
                    <td className="text-center font-semibold">{brl(g.valor)}</td>
                    <td className="whitespace-nowrap">
                      {f ? (
                        <>
                          <span className={`selo ${COR_FECHAMENTO[f.status]}`}>{STATUS_FECHAMENTO[f.status]}</span>
                          {g.abertos > 0 && <span className="selo ml-1 bg-amber-100 text-amber-800">+{g.abertos} novo(s)</span>}
                        </>
                      ) : (
                        <span className="selo bg-amber-100 text-amber-800">Em aberto</span>
                      )}
                    </td>
                    <td className="text-right">
                      {f ? (
                        <Link href={`/fechamentos/${f.id}`} className="btn-secundario">Abrir</Link>
                      ) : (
                        <form action={fecharClinica}>
                          <input type="hidden" name="clinica_id" value={c.id} />
                          <input type="hidden" name="mes" value={mes} />
                          <button className="btn-primario">Fechar mês</button>
                        </form>
                      )}
                    </td>
                  </LinhaClicavel>
                );
              })}
              <tr className="bg-slate-50 font-bold"><td>Total</td><td className="text-center">{atendimentos.length}</td><td className="text-center">{[...porClinica.values()].reduce((s, g) => s + g.proj, 0)}</td><td className="text-center">{brl(total)}</td><td /><td /></tr>
            </tbody>
          </table>
        </div>
      )}
      </section>

      <section className="space-y-2">
        <h2 className="font-bold text-marinho">Laudistas · a pagar</h2>
        {repasse.grupos.length === 0 ? (
          <div className="card text-center text-slate-500">Nenhum laudo com laudista em {nomeMes(mes)}.</div>
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="tabela">
              <thead><tr><th>Laudista</th><th className="text-center">Laudos</th><th className="text-center">Pendentes</th><th className="text-center">A pagar</th><th>Situação</th><th /></tr></thead>
              <tbody>
                {repasse.grupos.map((g) => {
                  const fl = fechLaudPor.get(g.laudista.id);
                  const mudou = fl && (fl.qtd !== g.atendimentos.length || Math.abs(Number(fl.total) - g.total) > 0.005);
                  return (
                  <LinhaClicavel key={g.laudista.id} href={`/laudistas/${g.laudista.id}?mes=${mes}`} className="hover:bg-slate-50">
                    <td className="font-medium">{g.laudista.nome}</td>
                    <td className="text-center">{g.atendimentos.length}</td>
                    <td className="text-center">{g.pendentes > 0 ? <span className="selo bg-amber-100 text-amber-800">{g.pendentes}</span> : <span className="selo bg-transparent text-slate-700">0</span>}</td>
                    <td className="text-center font-semibold">{brl(g.total)}</td>
                    <td className="whitespace-nowrap">
                      {fl ? (
                        <>
                          {fl.pago
                            ? <span className="selo bg-emerald-100 text-emerald-800">Pago em {dataBR(fl.data_pagamento)}</span>
                            : <span className="selo bg-sky-100 text-sky-800">Fechado</span>}
                          {mudou && <span className="selo ml-1 bg-amber-100 text-amber-800">mudou: {g.atendimentos.length - fl.qtd >= 0 ? "+" : ""}{g.atendimentos.length - fl.qtd} laudo(s), {brl(g.total - Number(fl.total))}</span>}
                        </>
                      ) : (
                        <span className="selo bg-amber-100 text-amber-800">Em aberto</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1">
                        <form action={fecharLaudistas}>
                          <input type="hidden" name="mes" value={mes} /><input type="hidden" name="laudista_id" value={g.laudista.id} />
                          {(!fl || mudou) && !fl?.pago && <button className="btn-primario !px-3 !py-1">{fl ? "Refechar" : "Fechar mês"}</button>}
                        </form>
                        {(!fl || !mudou) && !fl?.pago && (
                          <form action={pagarLaudista}>
                            <input type="hidden" name="mes" value={mes} /><input type="hidden" name="laudista_id" value={g.laudista.id} />
                            <button className="btn-primario !px-3 !py-1" title="Marca o repasse deste mês como pago hoje">Marcar pago</button>
                          </form>
                        )}
                        {fl?.pago && (
                          <form action={desfazerPagoLaudista}>
                            <input type="hidden" name="mes" value={mes} /><input type="hidden" name="laudista_id" value={g.laudista.id} />
                            <button className="btn-secundario !px-3 !py-1">Desmarcar pago</button>
                          </form>
                        )}
                        {fl && !fl.pago && (
                          <form action={reabrirLaudista}>
                            <input type="hidden" name="mes" value={mes} /><input type="hidden" name="laudista_id" value={g.laudista.id} />
                            <button className="btn-secundario !px-3 !py-1">Reabrir</button>
                          </form>
                        )}
                        <a href={`/fechamentos/repasse/pdf?${periodoQuery}&laudista=${g.laudista.id}`} target="_blank" className="btn-secundario !px-3 !py-1">PDF</a>
                        <a href={`/fechamentos/repasse/excel?${periodoQuery}&laudista=${g.laudista.id}`} className="btn-secundario !px-3 !py-1">Excel</a>
                      </div>
                    </td>
                  </LinhaClicavel>
                  );
                })}
                <tr className="bg-slate-50 font-bold"><td>Total</td><td className="text-center">{repasse.grupos.reduce((s, g) => s + g.atendimentos.length, 0)}</td><td className="text-center">{repasse.grupos.reduce((s, g) => s + g.pendentes, 0)}</td><td className="text-center">{brl(totalRepasse)}</td><td /><td /></tr>
              </tbody>
            </table>
          </div>
        )}
        {repasse.semLaudista > 0 && <p className="text-xs text-amber-700">{repasse.semLaudista} atendimento(s) do mês estão sem laudista e não entram no repasse.</p>}
      </section>
      </div>
    </div>
  );
}
