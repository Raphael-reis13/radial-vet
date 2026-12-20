import { brl } from "@/lib/precos";
import Link from "next/link";
import { carregarConfig, exigirUsuario, hojeISO } from "@/lib/dados";
import { totaisDespesas } from "@/lib/despesas";
import { Indicador } from "@/components/indicador";
import { AjudaImposto } from "@/components/ajuda-imposto";
import { estimarDoPeriodo } from "@/lib/imposto-dados";
import { listaParam, soUuids } from "@/lib/filtros";
import { FiltroMulti } from "@/components/filtro-multi";
import { SeletorPeriodo } from "@/components/seletor-periodo";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { lerPeriodo, type Params } from "@/lib/periodo";
import { carregarAReceber } from "@/lib/a-receber";
import { carregarCaixa } from "@/lib/caixa";
import { percentual, separarRecebido } from "@/lib/resumo";
import { QuemDeve } from "@/components/quem-deve";
import { ResultadoCaixa } from "@/components/resultado-caixa";
import { buscarTudo } from "@/lib/paginacao";

type Linha = {
  clinica_id: string; laudista_id: string | null;
  valor: number; valor_laudo: number; projecoes: number; tipo_exame: "raio_x" | "ecg"; plantao: boolean; status_cobranca: string;
  clinicas: { nome: string } | null; laudistas: { nome: string } | null;
};

type Grupo = { id: string | null; qtd: number; total: number };
function agrupar<T>(lista: T[], chave: (a: T) => string, valor: (a: T) => number, id: (a: T) => string | null = () => null) {
  const m = new Map<string, Grupo>();
  for (const a of lista) {
    const k = chave(a);
    const g = m.get(k) ?? { id: id(a), qtd: 0, total: 0 };
    g.qtd++; g.total += valor(a);
    m.set(k, g);
  }
  return [...m.entries()].sort((a, b) => b[1].total - a[1].total);
}

export default async function Financeiro({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const hoje = hojeISO();
  const per = lerPeriodo(p);
  const { de, ate, rotulo: rotuloPeriodo } = per;

  const fClinica = soUuids(listaParam(p.clinica));
  const fLaudista = soUuids(listaParam(p.laudista));
  const filtrado = fClinica.length > 0 || fLaudista.length > 0;
  const { supabase } = await exigirUsuario();

  const [config, periodo, receber, caixa, { data: clinicas }, { data: laudistas }, totaisDesp] = await Promise.all([
    carregarConfig(),
    buscarTudo((a, b) => {
      let q = supabase.from("atendimentos").select("data, clinica_id, laudista_id, valor, valor_laudo, projecoes, tipo_exame, plantao, status_cobranca, clinicas(nome), laudistas(nome)")
        .gte("data", de).lte("data", ate);
      if (fClinica.length) q = q.in("clinica_id", fClinica);
      if (fLaudista.length) q = q.in("laudista_id", fLaudista);
      return q.order("id").range(a, b);
    }),
    carregarAReceber(supabase, hoje),
    filtrado ? Promise.resolve(null) : carregarCaixa(supabase, de, ate),
    supabase.from("clinicas").select("id, nome").order("nome"),
    supabase.from("laudistas").select("id, nome").order("nome"),
    filtrado ? Promise.resolve({ total: 0, pagas: 0 }) : totaisDespesas(supabase, de, ate),
  ]);

  const lista = periodo as unknown as Linha[];
  const despesas = totaisDesp.total;
  const mesLink = per.tipo === "mes" ? per.mes : per.de.slice(0, 7);
  const faturado = lista.reduce((s, a) => s + Number(a.valor), 0);
  const repasse = lista.reduce((s, a) => s + Number(a.valor_laudo), 0);
  const est = await estimarDoPeriodo(supabase, config, de, ate, lista as unknown as { data: string; valor: number }[]);
  const imposto = est.total;
  const lucro = faturado - repasse - imposto - despesas;

  const { recebido, aReceber: faltaReceber } = separarRecebido(lista);

  const margem = new Map<string, { id: string; qtd: number; faturado: number; repasse: number }>();
  for (const a of lista) {
    const k = a.clinicas?.nome ?? "—";
    const g = margem.get(k) ?? { id: a.clinica_id, qtd: 0, faturado: 0, repasse: 0 };
    g.qtd++; g.faturado += Number(a.valor); g.repasse += Number(a.valor_laudo);
    margem.set(k, g);
  }
  const porMargem = [...margem.entries()].sort((a, b) => b[1].faturado - a[1].faturado);
  const porExame = agrupar(lista, (a) => (a.tipo_exame === "ecg" ? "ECG" : a.plantao ? "Raio-X (plantão)" : "Raio-X"), (a) => Number(a.valor));
  const porLaudista = agrupar(lista, (a) => a.laudistas?.nome ?? "Sem laudista", (a) => Number(a.valor_laudo), (a) => a.laudista_id);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-marinho">Financeiro</h1>

      <form className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-4"><SeletorPeriodo p={per} /></div>
        <FiltroMulti nome="clinica" rotulo="Clínica" todos="Todas" selecionados={fClinica}
          opcoes={(clinicas ?? []).map((c) => ({ valor: c.id, rotulo: c.nome as string }))} />
        <FiltroMulti nome="laudista" rotulo="Laudista" selecionados={fLaudista}
          opcoes={(laudistas ?? []).map((l) => ({ valor: l.id, rotulo: l.nome as string }))} />
        <div className="flex items-end"><button className="btn-primario h-[42px] w-full sm:w-auto">Aplicar</button></div>
      </form>
      <p className="-mt-3 text-sm text-slate-500">
        Período: {rotuloPeriodo} · {lista.length} atendimentos
        {filtrado && " · com filtro de clínica/laudista (despesas operacionais não entram no lucro)"}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Indicador href={`/atendimentos?mes=${mesLink}`} rotulo="Faturado" valor={brl(faturado)} destaque />
        <Indicador href={`/fechamentos?mes=${mesLink}`} rotulo="Repasse laudistas" valor={brl(repasse)} />
        <Indicador href="/configuracoes" rotulo={config.imposto_modo === "fixo" ? `Impostos (${Number(config.aliquota_imposto)}%)` : "Impostos (estimado)"} valor={brl(imposto)}
          detalhe={est.alertaFatorR ? "atenção: Fator R abaixo de 28%" : config.imposto_modo === "fixo" ? undefined : `DAS ${brl(est.das)} + INSS ${brl(est.inss)}`}
          ajuda={<AjudaImposto r={est} modo={config.imposto_modo ?? "simples"} anexo={config.simples_anexo ?? "3"} />} />
        <Indicador href={`/despesas?mes=${mesLink}`} rotulo="Despesas operacionais" valor={filtrado ? "—" : brl(despesas)}
          detalhe={filtrado ? undefined : totaisDesp.total > 0 ? `${brl(totaisDesp.total - totaisDesp.pagas)} ainda a pagar` : "ver aba Despesas"} />
        <Indicador rotulo="Lucro previsto" valor={brl(lucro)} detalhe={`${percentual(lucro, faturado)} do faturamento · pago ou não`} />
      </div>

      <ResultadoCaixa faturado={faturado} repasse={repasse} imposto={imposto} despesas={despesas} semDespesas={filtrado} lucro={lucro}
        recebido={recebido} faltaReceber={faltaReceber} caixa={caixa} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-marinho">A receber</h2>
        <Link href={`/fechamentos/cobranca?mes=${mesLink}`} className="btn-secundario">Cobrança por clínica →</Link>
      </div>
      <QuemDeve receber={receber} completo mes={mesLink} />

      <div className="grid gap-6 lg:grid-cols-3">
        <QuadroMargem linhas={porMargem} mes={mesLink} />
        <Quadro titulo="Faturamento por tipo de exame" cabecalho="Exame" linhas={porExame} />
        <Quadro titulo="A pagar aos laudistas (período)" cabecalho="Laudista" linhas={porLaudista} rota="/laudistas" mes={mesLink} exportar={{ href: `/fechamentos/repasse/excel?de=${de}&ate=${ate}${fLaudista.length === 1 ? `&laudista=${fLaudista[0]}` : ""}`, rotulo: "⬇ Excel" }} />
      </div>
    </div>
  );
}

function Quadro({ titulo, cabecalho, linhas, rota, mes, exportar }: { titulo: string; cabecalho: string; linhas: [string, Grupo][]; rota?: string; mes?: string; exportar?: { href: string; rotulo: string } }) {
  return (
    <section className="card p-0">
      <div className="flex items-center justify-between gap-2 p-4 pb-2">
        <h2 className="font-bold text-marinho">{titulo}</h2>
        {exportar && <a href={exportar.href} className="btn-secundario !px-3 !py-1">{exportar.rotulo}</a>}
      </div>
      <div className="limite-5">
      <table className="tabela">
        <thead><tr><th>{cabecalho}</th><th className="text-right">Qtd.</th><th className="text-right">Valor</th></tr></thead>
        <tbody>
          {linhas.map(([nome, g]) => (
            <LinhaClicavel key={nome} href={rota && g.id ? `${rota}/${g.id}?mes=${mes}` : undefined} className="hover:bg-slate-50"><td>{nome}</td><td className="text-right">{g.qtd}</td><td className="text-right font-semibold">{brl(g.total)}</td></LinhaClicavel>
          ))}
          {linhas.length === 0 && <tr><td colSpan={3} className="text-center text-slate-400">Sem dados no período.</td></tr>}
        </tbody>
      </table>
      </div>
    </section>
  );
}


/** Por clínica: quanto foi cobrado, quanto vai para o laudista e quanto sobra para a empresa ("fica"). */
function QuadroMargem({ linhas, mes }: { linhas: [string, { id: string; qtd: number; faturado: number; repasse: number }][]; mes: string }) {
  return (
    <section className="card p-0">
      <div className="p-4 pb-2">
        <h2 className="font-bold text-marinho">Quanto fica, por clínica</h2>
        <p className="text-xs text-slate-400">Faturado − repasse ao laudista (antes de impostos e despesas).</p>
      </div>
      <div className="limite-5">
        <table className="tabela">
          <thead><tr><th>Clínica</th><th className="text-right">Faturado</th><th className="text-right">Repasse</th><th className="text-right">Fica</th></tr></thead>
          <tbody>
            {linhas.map(([nome, g]) => (
              <LinhaClicavel key={nome} href={`/clinicas/${g.id}?mes=${mes}`} className="hover:bg-slate-50">
                <td>{nome}</td><td className="text-right">{brl(g.faturado)}</td><td className="text-right text-slate-500">{brl(g.repasse)}</td>
                <td className="text-right font-semibold text-emerald-700">{brl(g.faturado - g.repasse)}</td>
              </LinhaClicavel>
            ))}
            {linhas.length === 0 && <tr><td colSpan={4} className="text-center text-slate-400">Sem dados no período.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
