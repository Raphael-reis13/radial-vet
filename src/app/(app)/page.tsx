import Link from "next/link";
import { SeletorMes } from "@/components/calendario";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { totaisDespesas } from "@/lib/despesas";
import { Indicador } from "@/components/indicador";
import { AjudaImposto } from "@/components/ajuda-imposto";
import { estimarDoPeriodo } from "@/lib/imposto-dados";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { QuemDeve } from "@/components/quem-deve";
import { percentual } from "@/lib/resumo";
import { carregarAReceber } from "@/lib/a-receber";
import { carregarConfig, dataBR, exigirUsuario, hojeISO, intervaloMes, type Atendimento } from "@/lib/dados";

type Linha = Pick<Atendimento, "id" | "data" | "valor" | "valor_laudo" | "projecoes" | "tipo_exame" | "laudo_status" | "status_cobranca" | "animal_nome" | "plantao" | "clinica_id" | "laudista_id"> & {
  clinicas: { nome: string } | null;
  laudistas: { nome: string } | null;
};

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function agrupar(lista: Linha[], chave: (a: Linha) => string, id: (a: Linha) => string | null) {
  const m = new Map<string, { id: string | null; qtd: number; projecoes: number; valor: number; repasse: number }>();
  for (const a of lista) {
    const k = chave(a);
    const g = m.get(k) ?? { id: id(a), qtd: 0, projecoes: 0, valor: 0, repasse: 0 };
    g.qtd++; g.projecoes += a.projecoes; g.valor += Number(a.valor); g.repasse += Number(a.valor_laudo);
    m.set(k, g);
  }
  return [...m.entries()].sort((a, b) => b[1].valor - a[1].valor);
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes: mesParam } = await searchParams;
  const hoje = hojeISO();
  const mes = mesParam || hoje.slice(0, 7);
  const { inicio, fim } = intervaloMes(mes);
  const { supabase, perfil } = await exigirUsuario();

  const campos = "id, data, valor, valor_laudo, projecoes, tipo_exame, laudo_status, status_cobranca, animal_nome, plantao, clinica_id, laudista_id, clinicas(nome), laudistas(nome)";
  const [config, doMes, receber, totaisDesp] = await Promise.all([
    carregarConfig(),
    buscarTudo((de, ate) =>
      supabase.from("atendimentos").select(campos).gte("data", inicio).lte("data", fim)
        .order("data", { ascending: false }).order("id").range(de, ate),
    ),
    carregarAReceber(supabase, hoje),
    totaisDespesas(supabase, inicio, fim),
  ]);
  const lista = doMes as unknown as Linha[];
  const despesas = totaisDesp.total;

  const faturado = lista.reduce((s, a) => s + Number(a.valor), 0);
  const repasse = lista.reduce((s, a) => s + Number(a.valor_laudo), 0);
  const est = await estimarDoPeriodo(supabase, config, inicio, fim, lista);
  const imposto = est.total;
  const lucro = faturado - repasse - imposto - despesas;
  const hojeQtd = lista.filter((a) => a.data === hoje);
  const pendentesLaudo = lista.filter((a) => a.laudo_status === "pendente").length;

  const porClinica = agrupar(lista, (a) => a.clinicas?.nome ?? "—", (a) => a.clinica_id);
  const porLaudista = agrupar(lista, (a) => a.laudistas?.nome ?? "Sem laudista", (a) => a.laudista_id);
  const [ano, m] = mes.split("-").map(Number);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Olá, {perfil?.nome}</p>
          <h1 className="text-2xl font-bold text-marinho">Resumo de {NOMES_MES[m - 1]} de {ano}</h1>
        </div>
        <SeletorMes valor={mes} auto />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador href={`/atendimentos?mes=${mes}`} rotulo="Faturado no mês" valor={brl(faturado)} detalhe={`${lista.length} atendimentos`} destaque />
        <Indicador href={`/fechamentos?mes=${mes}`} rotulo="Repasse laudistas" valor={brl(repasse)} detalhe={`${pendentesLaudo} laudos pendentes`} />
        <Indicador href="/configuracoes" rotulo={config.imposto_modo === "fixo" ? `Impostos (${Number(config.aliquota_imposto)}%)` : "Impostos (estimado)"} valor={brl(imposto)}
          detalhe={est.alertaFatorR ? "atenção: Fator R abaixo de 28%" : config.imposto_modo === "fixo" ? "alíquota fixa" : `DAS ${brl(est.das)} + INSS ${brl(est.inss)}`}
          ajuda={<AjudaImposto r={est} modo={config.imposto_modo ?? "simples"} anexo={config.simples_anexo ?? "3"} />} />
        <Indicador href={`/financeiro?tipo=mes&mes=${mes}`} rotulo="Lucro previsto" valor={brl(lucro)} detalhe={`${percentual(lucro, faturado)} do faturamento · faturado − repasse − impostos − despesas`} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Indicador href="/atendimentos" rotulo="Hoje" valor={`${hojeQtd.length} atendimento(s)`} detalhe={brl(hojeQtd.reduce((s, a) => s + Number(a.valor), 0))} />
        <Indicador href="/financeiro" rotulo="A receber (todos os meses, não pagos)" valor={brl(receber.total)} detalhe={receber.vencido > 0 ? `${brl(receber.vencido)} vencido` : undefined} />
        <Indicador href={`/despesas?mes=${mes}`} rotulo="Despesas operacionais do mês" valor={brl(despesas)}
          detalhe={totaisDesp.total > 0 ? `${brl(totaisDesp.total - totaisDesp.pagas)} ainda a pagar` : undefined} />
      </div>

      <QuemDeve receber={receber} mes={mes} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto p-0">
          <h2 className="p-4 pb-2 font-bold text-marinho">Por clínica</h2>
          <table className="tabela">
            <thead><tr><th>Clínica</th><th className="text-right">Atend.</th><th className="text-right">Proj.</th><th className="text-right">Valor</th></tr></thead>
            <tbody>
              {porClinica.map(([nome, g]) => (
                <LinhaClicavel key={nome} href={g.id ? `/clinicas/${g.id}?mes=${mes}` : undefined} className="hover:bg-slate-50"><td>{nome}</td><td className="text-right">{g.qtd}</td><td className="text-right">{g.projecoes}</td><td className="text-right font-semibold">{brl(g.valor)}</td></LinhaClicavel>
              ))}
              {porClinica.length === 0 && <tr><td colSpan={4} className="text-center text-slate-400">Sem atendimentos no mês.</td></tr>}
            </tbody>
          </table>
        </section>

        <section className="card overflow-x-auto p-0">
          <h2 className="p-4 pb-2 font-bold text-marinho">Por laudista</h2>
          <table className="tabela">
            <thead><tr><th>Laudista</th><th className="text-right">Laudos</th><th className="text-right">A repassar</th></tr></thead>
            <tbody>
              {porLaudista.map(([nome, g]) => (
                <LinhaClicavel key={nome} href={g.id ? `/laudistas/${g.id}?mes=${mes}` : undefined} className="hover:bg-slate-50"><td>{nome}</td><td className="text-right">{g.qtd}</td><td className="text-right font-semibold">{brl(g.repasse)}</td></LinhaClicavel>
              ))}
              {porLaudista.length === 0 && <tr><td colSpan={3} className="text-center text-slate-400">Sem laudos no mês.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>

      <section className="card p-0">
        <div className="flex items-center justify-between p-4 pb-2">
          <h2 className="font-bold text-marinho">Últimos lançamentos</h2>
          <Link href={`/atendimentos?mes=${mes}`} className="text-sm text-turquesa hover:underline">Ver todos</Link>
        </div>
        <ul>
          {lista.slice(0, 8).map((a) => (
            <li key={a.id} className="border-t border-slate-100">
              <Link href={`/atendimentos/${a.id}`} className="flex justify-between px-4 py-2 text-sm hover:bg-slate-50">
                <span>
                  <span className="text-slate-400">{dataBR(a.data)}</span> · {a.clinicas?.nome} · <b>{a.animal_nome}</b>
                  {a.plantao && <span className="selo ml-1 bg-orange-100 text-orange-700">Plantão</span>}
                </span>
                <span className="font-semibold">{brl(a.valor)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

