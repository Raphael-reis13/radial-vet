import Link from "next/link";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { dataBR, exigirUsuario, hojeISO, intervaloMes } from "@/lib/dados";
import { mesValido, nomeMes } from "@/lib/fechamento";
import { carregarCategoriasExtras, iconeCategoria, type Despesa } from "@/lib/despesas";
import { carregarConfig } from "@/lib/dados";
import { estimarDoPeriodo } from "@/lib/imposto-dados";
import { carregarCaixa } from "@/lib/caixa";
import { comparar, separarRecebido } from "@/lib/resumo";
import { ResultadoCaixa } from "@/components/resultado-caixa";
import { ModalBotao } from "@/components/modal";
import { SeletorMes } from "@/components/calendario";
import { alternarPago } from "./acoes";
import { ExcluirDespesa } from "./excluir-despesa";
import { FormDespesa } from "./form-despesa";

type Situacao = "todas" | "a_pagar" | "pagas";

export default async function Despesas({ searchParams }: { searchParams: Promise<{ mes?: string; situacao?: string; q?: string }> }) {
  const { mes: mesParam, situacao: sitParam, q: busca = "" } = await searchParams;
  const hoje = hojeISO();
  const mes = mesValido(mesParam) ? mesParam : hoje.slice(0, 7);
  const situacao: Situacao = sitParam === "a_pagar" || sitParam === "pagas" ? sitParam : "todas";
  const { inicio, fim } = intervaloMes(mes);
  const { supabase } = await exigirUsuario();

  let lista: Despesa[] = [];
  let semTabela = false;
  try {
    lista = (await buscarTudo((de, ate) =>
      supabase.from("despesas").select("*").gte("data", inicio).lte("data", fim).order("data", { ascending: true }).order("id").range(de, ate),
    )) as Despesa[];
  } catch {
    semTabela = true; // migração 003 ainda não foi rodada no Supabase
  }
  const extras = await carregarCategoriasExtras(supabase);

  // Mês anterior (para comparar) e o resultado do mês (faturado, repasse, imposto, caixa)
  const [anoAtual, mesAtual] = mes.split("-").map(Number);
  const anterior = new Date(Date.UTC(anoAtual, mesAtual - 2, 1));
  const mesAnterior = `${anterior.getUTCFullYear()}-${String(anterior.getUTCMonth() + 1).padStart(2, "0")}`;
  const ant = intervaloMes(mesAnterior);
  let listaAnterior: Despesa[] = [];
  try {
    listaAnterior = (await buscarTudo((de, ate) =>
      supabase.from("despesas").select("*").gte("data", ant.inicio).lte("data", ant.fim).order("id").range(de, ate),
    )) as Despesa[];
  } catch { /* sem tabela: já avisado acima */ }
  const [config, doMes, caixa] = await Promise.all([
    carregarConfig(),
    buscarTudo<{ data: string; valor: number; valor_laudo: number; status_cobranca: string }>((de, ate) =>
      supabase.from("atendimentos").select("id, data, valor, valor_laudo, status_cobranca").gte("data", inicio).lte("data", fim).order("id").range(de, ate),
    ),
    carregarCaixa(supabase, inicio, fim),
  ]);
  const faturado = doMes.reduce((s, a) => s + Number(a.valor), 0);
  const repasse = doMes.reduce((s, a) => s + Number(a.valor_laudo), 0);
  const { recebido, aReceber: faltaReceber } = separarRecebido(doMes);
  const imposto = (await estimarDoPeriodo(supabase, config, inicio, fim, doMes)).total;
  const semColunaPago = lista.length > 0 && !("pago" in lista[0]);

  // Parcela "3/12": posição da despesa dentro da série mensal e tamanho da série
  const parcela = new Map<string, { n: number; de: number }>();
  const seriesDoMes = [...new Set(lista.map((d) => d.serie_id).filter((x): x is string => !!x))];
  if (seriesDoMes.length) {
    const todas = await buscarTudo<{ id: string; serie_id: string }>((a, b) =>
      supabase.from("despesas").select("id, serie_id").in("serie_id", seriesDoMes).order("data").order("id").range(a, b),
    );
    const contagem = new Map<string, number>();
    for (const d of todas) contagem.set(d.serie_id, (contagem.get(d.serie_id) ?? 0) + 1);
    const posicao = new Map<string, number>();
    for (const d of todas) {
      const n = (posicao.get(d.serie_id) ?? 0) + 1;
      posicao.set(d.serie_id, n);
      parcela.set(d.id, { n, de: contagem.get(d.serie_id)! });
    }
  }

  const total = lista.reduce((s, d) => s + Number(d.valor), 0);
  const pagas = lista.filter((d) => d.pago).reduce((s, d) => s + Number(d.valor), 0);
  const qtdPagas = lista.filter((d) => d.pago).length;
  const porCategoria = new Map<string, number>();
  for (const d of lista) porCategoria.set(d.categoria, (porCategoria.get(d.categoria) ?? 0) + Number(d.valor));
  const categorias = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
  const totalAnterior = listaAnterior.reduce((s, d) => s + Number(d.valor), 0);
  const porCategoriaAnterior = new Map<string, number>();
  for (const d of listaAnterior) porCategoriaAnterior.set(d.categoria, (porCategoriaAnterior.get(d.categoria) ?? 0) + Number(d.valor));
  const cmpTotal = comparar(total, totalAnterior);
  /** "▲ 12% vs mês anterior" (despesa maior = vermelho, menor = verde) */
  const seta = (c: { diferenca: number; percentual: number | null }) =>
    c.diferenca === 0 ? "igual ao mês anterior"
    : `${c.diferenca > 0 ? "▲" : "▼"} ${c.percentual !== null ? `${Math.abs(c.percentual)}%` : brl(Math.abs(c.diferenca))} vs mês anterior`;
  const corSeta = (c: { diferenca: number }) => (c.diferenca > 0 ? "text-red-600" : c.diferenca < 0 ? "text-emerald-600" : "text-slate-400");
  const lucro = faturado - repasse - imposto - total;

  const termo = busca.trim().toLowerCase();
  const visiveis = lista.filter((d) =>
    (situacao === "todas" || (situacao === "pagas" ? d.pago : !d.pago)) &&
    (!termo || `${d.descricao} ${d.categoria} ${d.observacoes ?? ""}`.toLowerCase().includes(termo)));

  const link = (s: Situacao) => `/despesas?mes=${mes}${s === "todas" ? "" : `&situacao=${s}`}${busca ? `&q=${encodeURIComponent(busca)}` : ""}`;

  if (semTabela)
    return (
      <div className="card max-w-xl space-y-2">
        <h1 className="text-lg font-bold text-marinho">Falta criar a tabela de despesas</h1>
        <p className="text-sm text-slate-600">
          No Supabase, abra o <b>SQL Editor → New query</b>, cole o conteúdo do arquivo <code>supabase/migrations/003_despesas_pix.sql</code> e clique em <b>Run</b>. Depois recarregue esta página.
        </p>
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-marinho">Despesas operacionais</h1>
          <p className="text-sm text-slate-500">Financiamento, combustível, manutenção e outros custos. Elas abatem do lucro estimado.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeletorMes valor={mes} auto />
          <ModalBotao rotulo="+ Nova despesa" titulo="Nova despesa" fecharFora={false}><FormDespesa hoje={hoje} extras={extras} /></ModalBotao>
        </div>
      </div>

      {semColunaPago && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Para marcar despesas como pagas, rode a migração <code>supabase/migrations/006_despesas_pago.sql</code> no Supabase.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card border-l-4 border-l-red-400">
          <div className="rotulo">Total em {nomeMes(mes)}</div>
          <div className="text-2xl font-bold text-red-700">{brl(total)}</div>
          <div className="text-xs text-slate-400">{lista.length} despesa(s)</div>
          {listaAnterior.length > 0 && <div className={`text-xs font-semibold ${corSeta(cmpTotal)}`}>{seta(cmpTotal)}</div>}
        </div>
        <div className="card border-l-4 border-l-emerald-400">
          <div className="rotulo">Já pagas</div>
          <div className="text-2xl font-bold text-emerald-700">{brl(pagas)}</div>
          <div className="text-xs text-slate-400">{qtdPagas} de {lista.length}</div>
        </div>
        <div className="card border-l-4 border-l-amber-400">
          <div className="rotulo">A pagar</div>
          <div className="text-2xl font-bold text-amber-700">{brl(total - pagas)}</div>
          <div className="text-xs text-slate-400">{lista.length - qtdPagas} pendente(s)</div>
        </div>
        <div className="card border-l-4 border-l-turquesa">
          <div className="rotulo">Maior categoria</div>
          <div className="truncate text-lg font-bold text-marinho">{categorias[0]?.[0] ?? "—"}</div>
          <div className="text-xs text-slate-400">{categorias[0] ? brl(categorias[0][1]) : "sem despesas"}</div>
        </div>
      </div>

      <ResultadoCaixa faturado={faturado} repasse={repasse} imposto={imposto} despesas={total} lucro={lucro}
        recebido={recebido} faltaReceber={faltaReceber} caixa={caixa} />

      {categorias.length > 0 && (
        <section className="card">
          <h2 className="mb-3 text-sm font-bold text-marinho">Por categoria</h2>
          <ul className="space-y-2">
            {categorias.map(([nome, v]) => {
              const c = comparar(v, porCategoriaAnterior.get(nome) ?? 0);
              return (
              <li key={nome} className="grid grid-cols-[11rem_1fr_6rem_7rem] items-center gap-3 text-sm">
                <span className="truncate text-slate-600"><span aria-hidden>{iconeCategoria(nome)}</span> {nome}</span>
                <span className="h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-turquesa" style={{ width: `${total ? (v / total) * 100 : 0}%` }} /></span>
                <span className="text-right font-semibold">{brl(v)}</span>
                <span className={`text-right text-xs font-semibold ${listaAnterior.length ? corSeta(c) : "text-slate-300"}`}>
                  {listaAnterior.length ? (c.diferenca === 0 ? "=" : `${c.diferenca > 0 ? "▲" : "▼"} ${c.percentual !== null ? `${Math.abs(c.percentual)}%` : "novo"}`) : ""}
                </span>
              </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-3">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm font-semibold">
            {([["todas", "Todas"], ["a_pagar", "A pagar"], ["pagas", "Pagas"]] as const).map(([k, r]) => (
              <Link key={k} href={link(k)} className={`rounded-md px-3 py-1 ${situacao === k ? "bg-white text-marinho shadow-sm" : "text-slate-500 hover:text-marinho"}`}>{r}</Link>
            ))}
          </div>
          <form className="flex gap-2">
            <input type="hidden" name="mes" value={mes} />
            {situacao !== "todas" && <input type="hidden" name="situacao" value={situacao} />}
            <input name="q" defaultValue={busca} placeholder="Buscar despesa…" className="campo w-56 py-1.5 text-sm" />
          </form>
        </div>

        {visiveis.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Nenhuma despesa {lista.length ? "com esse filtro" : `em ${nomeMes(mes)}`}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr><th className="w-14">Nº</th><th className="w-20">Data</th><th>Descrição</th><th>Categoria</th><th>Situação</th><th>Valor</th><th /></tr>
              </thead>
              <tbody>
                {visiveis.map((d) => {
                  const par = parcela.get(d.id);
                  return (
                    <tr key={d.id} className="align-middle hover:bg-slate-50">
                      <td className="whitespace-nowrap text-xs text-slate-400">{d.numero ?? ""}</td>
                      <td className="whitespace-nowrap font-medium text-slate-600">{dataBR(d.data).slice(0, 5)}</td>
                      <td>
                        <span className="font-semibold text-marinho">{d.descricao}</span>
                        {par ? (
                          <span className="selo ml-2 bg-violet-100 text-violet-800" title="Despesa mensal: parcela deste mês e total de parcelas">
                            ↻ Mensal · parcela {par.n} de {par.de}
                          </span>
                        ) : (
                          <span className="selo ml-2 bg-slate-100 text-slate-600" title="Despesa que acontece uma vez só">Pontual</span>
                        )}
                        {d.observacoes && <span className="block text-xs text-slate-400">{d.observacoes}</span>}
                      </td>
                      <td><span className="selo bg-slate-100 text-slate-700"><span aria-hidden>{iconeCategoria(d.categoria)}</span> {d.categoria}</span></td>
                      <td>
                        <form action={alternarPago}>
                          <input type="hidden" name="id" value={d.id} />
                          <input type="hidden" name="pago" value={d.pago ? "0" : "1"} />
                          <button className={`selo cursor-pointer transition ${d.pago ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "bg-amber-100 text-amber-800 hover:bg-amber-200"}`}
                            title="Clique para alterar (só para conferência)">
                            {d.pago ? "● Paga" : "○ A pagar"}
                          </button>
                        </form>
                      </td>
                      <td className="whitespace-nowrap font-semibold">{brl(d.valor)}</td>
                      <td className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <ModalBotao rotulo="Editar" titulo="Editar despesa" classe="btn-secundario !px-3 !py-1" fecharFora={false}>
                            <FormDespesa despesa={d} hoje={hoje} extras={extras} />
                          </ModalBotao>
                          <ExcluirDespesa id={d.id} emSerie={Boolean(d.serie_id)} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
