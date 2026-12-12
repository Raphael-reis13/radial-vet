import Link from "next/link";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { dataBR, exigirUsuario, STATUS_COBRANCA } from "@/lib/dados";
import { consultaAtendimentos, lerFiltrosRelatorio } from "@/lib/consulta-atendimentos";
import { type LinhaAtendimento } from "@/lib/fechamento";
import { type Params } from "@/lib/periodo";
import { FiltroMulti } from "@/components/filtro-multi";
import { SeletorPeriodo } from "@/components/seletor-periodo";
import { LinhaClicavel } from "@/components/linha-clicavel";

const LIMITE_TELA = 200;

function agrupar(lista: LinhaAtendimento[], chave: (a: LinhaAtendimento) => string, valor: (a: LinhaAtendimento) => number) {
  const m = new Map<string, { qtd: number; total: number }>();
  for (const a of lista) {
    const k = chave(a);
    const g = m.get(k) ?? { qtd: 0, total: 0 };
    g.qtd++; g.total += valor(a);
    m.set(k, g);
  }
  return [...m.entries()].sort((a, b) => b[1].total - a[1].total);
}

export default async function Relatorios({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const f = lerFiltrosRelatorio(p);
  const { supabase } = await exigirUsuario();

  const [dados, { data: clinicas }, { data: laudistas }] = await Promise.all([
    buscarTudo((de, ate) => consultaAtendimentos(supabase, f, "*, clinicas(nome), laudistas(nome)").range(de, ate)),
    supabase.from("clinicas").select("id, nome").order("nome"),
    supabase.from("laudistas").select("id, nome").order("nome"),
  ]);
  const lista = dados as unknown as LinhaAtendimento[];
  const faturado = lista.reduce((s, a) => s + Number(a.valor), 0);
  const repasse = lista.reduce((s, a) => s + Number(a.valor_laudo), 0);
  const projecoes = lista.reduce((s, a) => s + a.projecoes, 0);

  // mesmos filtros para o botão de Excel
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, x);
  const link = `/relatorios/excel?${qs.toString()}`;

  const quadros: [string, string, [string, { qtd: number; total: number }][]][] = [
    ["Por clínica", "Clínica", agrupar(lista, (a) => a.clinicas?.nome ?? "—", (a) => Number(a.valor))],
    ["Por laudista (repasse)", "Laudista", agrupar(lista, (a) => a.laudistas?.nome ?? "Sem laudista", (a) => Number(a.valor_laudo))],
    ["Por tipo de exame", "Exame", agrupar(lista, (a) => (a.tipo_exame === "ecg" ? "ECG" : a.plantao ? "Raio-X (plantão)" : "Raio-X"), (a) => Number(a.valor))],
    ["Por situação de cobrança", "Situação", agrupar(lista, (a) => STATUS_COBRANCA[a.status_cobranca], (a) => Number(a.valor))],
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-marinho">Relatórios</h1>
        <p className="text-sm text-slate-500">Monte o recorte que precisar (os filtros se acumulam) e baixe em Excel.</p>
      </div>

      <form className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-4"><SeletorPeriodo p={f.periodo} /></div>
        <FiltroMulti nome="clinica" rotulo="Clínica" todos="Todas" selecionados={f.clinicas}
          opcoes={(clinicas ?? []).map((c) => ({ valor: c.id, rotulo: c.nome as string }))} />
        <FiltroMulti nome="laudista" rotulo="Laudista" selecionados={f.laudistaBruto}
          opcoes={[{ valor: "sem", rotulo: "Sem laudista" }, ...(laudistas ?? []).map((l) => ({ valor: l.id, rotulo: l.nome as string }))]} />
        <FiltroMulti nome="cobranca" rotulo="Cobrança" todos="Todas" selecionados={f.cobranca}
          opcoes={Object.entries(STATUS_COBRANCA).map(([valor, rotulo]) => ({ valor, rotulo }))} />
        <FiltroMulti nome="exame" rotulo="Exame" selecionados={f.exame}
          opcoes={[{ valor: "raio_x", rotulo: "Raio-X" }, { valor: "ecg", rotulo: "ECG" }]} />
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
          <button className="btn-primario">Aplicar filtros</button>
          <Link href="/relatorios" className="btn-secundario">Limpar</Link>
          <a href={link} className="btn-primario">⬇ Baixar Excel (relatório completo)</a>
        </div>
      </form>

      <p className="text-sm text-slate-500">Período: {f.periodo.rotulo}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><div className="rotulo">Atendimentos</div><div className="text-xl font-bold">{lista.length}</div></div>
        <div className="card"><div className="rotulo">Projeções</div><div className="text-xl font-bold">{projecoes}</div></div>
        <div className="card"><div className="rotulo">Faturado</div><div className="text-xl font-bold text-marinho">{brl(faturado)}</div></div>
        <div className="card"><div className="rotulo">Repasse laudistas</div><div className="text-xl font-bold">{brl(repasse)}</div></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {quadros.map(([titulo, cab, linhas]) => (
          <section key={titulo} className="card p-0">
            <h2 className="p-4 pb-2 font-bold text-marinho">{titulo}</h2>
            <div className="limite-5">
            <table className="tabela">
              <thead><tr><th>{cab}</th><th className="text-right">Qtd.</th><th className="text-right">Valor</th></tr></thead>
              <tbody>
                {linhas.map(([nome, g]) => (
                  <tr key={nome}><td>{nome}</td><td className="text-right">{g.qtd}</td><td className="text-right font-semibold">{brl(g.total)}</td></tr>
                ))}
                {linhas.length === 0 && <tr><td colSpan={3} className="text-center text-slate-400">Sem dados.</td></tr>}
              </tbody>
            </table>
            </div>
          </section>
        ))}
      </div>

      <section className="card overflow-x-auto p-0">
        <h2 className="p-4 pb-2 font-bold text-marinho">Atendimentos {lista.length > LIMITE_TELA && <span className="text-xs font-normal text-slate-400">(mostrando os {LIMITE_TELA} primeiros; o Excel traz todos)</span>}</h2>
        <table className="tabela">
          <thead><tr><th>Data</th><th>Clínica</th><th>Pet / Tutor</th><th>Veterinário</th><th>Exame</th><th className="text-right">Valor</th><th>Laudista</th></tr></thead>
          <tbody>
            {lista.slice(0, LIMITE_TELA).map((a) => (
              <LinhaClicavel key={a.id} href={`/atendimentos/${a.id}`} className="hover:bg-slate-50">
                <td className="whitespace-nowrap">{dataBR(a.data)}</td>
                <td>{a.clinicas?.nome}</td>
                <td>{a.animal_nome} <span className="text-slate-400">/ {a.tutor_nome || "Não informado"}</span></td>
                <td>{a.veterinario_solicitante ?? <span className="text-slate-300">—</span>}</td>
                <td className="whitespace-nowrap">{a.tipo_exame === "ecg" ? "ECG" : `${a.projecoes} proj.`}</td>
                <td className="text-right font-semibold whitespace-nowrap">{brl(a.valor)}</td>
                <td>{a.laudistas?.nome ?? <span className="text-slate-300">—</span>}</td>
              </LinhaClicavel>
            ))}
            {lista.length === 0 && <tr><td colSpan={7} className="text-center text-slate-400">Nenhum atendimento com esses filtros.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
