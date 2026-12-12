import Link from "next/link";
import { SeletorMes } from "@/components/calendario";
import { notFound } from "next/navigation";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { carregarConfig, dataBR, exigirUsuario, hojeISO, intervaloMes, type Laudista } from "@/lib/dados";
import { mesValido, nomeMes } from "@/lib/fechamento";
import { FormAcao } from "@/components/form-acao";
import { ExcluirCadastro } from "@/components/excluir-cadastro";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { CamposLaudista } from "../campos-laudista";
import { excluirLaudista, salvarLaudista } from "../../cadastros-acoes";

type Linha = {
  id: string; data: string; animal_nome: string; tipo_exame: "raio_x" | "ecg"; projecoes: number;
  laudo_status: "pendente" | "enviado"; valor_laudo: number; clinicas: { nome: string } | null;
};

export default async function ResumoLaudista({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mes?: string }> }) {
  const { id } = await params;
  const { mes: mesParam } = await searchParams;
  const mes = mesValido(mesParam) ? mesParam : hojeISO().slice(0, 7);
  const { inicio, fim } = intervaloMes(mes);
  const { supabase, perfil } = await exigirUsuario();

  const [config, { data }, doMes, todos] = await Promise.all([
    carregarConfig(),
    supabase.from("laudistas").select("*").eq("id", id).maybeSingle(),
    buscarTudo((a, b) =>
      supabase.from("atendimentos").select("id, data, animal_nome, tipo_exame, projecoes, laudo_status, valor_laudo, clinicas(nome)")
        .eq("laudista_id", id).gte("data", inicio).lte("data", fim).order("data", { ascending: false }).order("id").range(a, b),
    ),
    buscarTudo((a, b) =>
      supabase.from("atendimentos").select("valor_laudo, laudo_status").eq("laudista_id", id).order("id").range(a, b),
    ),
  ]);
  if (!data) notFound();
  const l = data as Laudista;
  const lista = doMes as unknown as Linha[];

  const total = lista.reduce((s, a) => s + Number(a.valor_laudo), 0);
  const pendentes = lista.filter((a) => a.laudo_status === "pendente").length;
  const totalGeral = (todos as { valor_laudo: number }[]).reduce((s, a) => s + Number(a.valor_laudo), 0);

  const porClinica = new Map<string, { qtd: number; total: number }>();
  for (const a of lista) {
    const k = a.clinicas?.nome ?? "—";
    const g = porClinica.get(k) ?? { qtd: 0, total: 0 };
    g.qtd++; g.total += Number(a.valor_laudo);
    porClinica.set(k, g);
  }
  const clinicas = [...porClinica.entries()].sort((a, b) => b[1].total - a[1].total);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/laudistas" className="text-sm text-slate-500 hover:underline">← Laudistas</Link>
          <h1 className="text-2xl font-bold text-marinho">{l.nome} {!l.ativo && <span className="text-sm font-normal text-slate-500">(inativo)</span>}</h1>
          <p className="text-sm text-slate-500">
            {brl(l.valor_laudo)} por laudo · {l.autonomo ? `Autônomo${l.documento ? ` · ${l.documento}` : ""}` : l.empresa || "Sem empresa informada"}
            {l.telefone && ` · ${l.telefone}`}
          </p>
        </div>
        <SeletorMes valor={mes} auto />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><div className="rotulo">Laudos em {nomeMes(mes)}</div><div className="text-xl font-bold">{lista.length}</div></div>
        <div className="card"><div className="rotulo">Pendentes</div><div className={`text-xl font-bold ${pendentes ? "text-amber-700" : ""}`}>{pendentes}</div></div>
        <div className="card"><div className="rotulo">A pagar no mês</div><div className="text-xl font-bold text-marinho">{brl(total)}</div></div>
        <div className="card"><div className="rotulo">Total de todos os meses</div><div className="text-xl font-bold">{brl(totalGeral)}</div></div>
      </div>

      {clinicas.length > 0 && (
        <section className="card p-0">
          <h2 className="p-4 pb-2 font-bold text-marinho">Por clínica</h2>
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Clínica</th><th className="text-right">Laudos</th><th className="text-right">Repasse</th></tr></thead>
              <tbody>{clinicas.map(([nome, g]) => <tr key={nome}><td>{nome}</td><td className="text-right">{g.qtd}</td><td className="text-right font-semibold">{brl(g.total)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card p-0">
        <h2 className="p-4 pb-2 font-bold text-marinho">Laudos do mês</h2>
        {lista.length === 0 ? (
          <p className="p-4 pt-0 text-sm text-slate-500">Nenhum laudo em {nomeMes(mes)}.</p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="tabela">
              <thead><tr><th>Data</th><th>Animal</th><th>Clínica</th><th>Exame</th><th>Laudo</th><th className="text-right">Repasse</th></tr></thead>
              <tbody>
                {lista.map((a) => (
                  <LinhaClicavel key={a.id} href={`/atendimentos/${a.id}`} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap">{dataBR(a.data)}</td>
                    <td className="font-semibold">{a.animal_nome}</td>
                    <td>{a.clinicas?.nome ?? "—"}</td>
                    <td>{a.tipo_exame === "ecg" ? "ECG" : `${a.projecoes} proj.`}</td>
                    <td>{a.laudo_status === "enviado" ? <span className="selo bg-emerald-100 text-emerald-800">Enviado</span> : <span className="selo bg-amber-100 text-amber-800">Pendente</span>}</td>
                    <td className="text-right whitespace-nowrap">{brl(a.valor_laudo)}</td>
                  </LinhaClicavel>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <details className="card">
        <summary className="cursor-pointer font-bold text-marinho">Editar cadastro</summary>
        <FormAcao acao={salvarLaudista} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={l.id} />
          <CamposLaudista laudista={l} valorPadrao={config.valor_laudo_padrao} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={l.ativo} className="h-4 w-4 accent-turquesa" /> Ativo</label>
        </FormAcao>
      </details>

      {perfil?.papel === "admin" && (
        <section className="card border-red-200">
          <h2 className="mb-1 font-bold text-red-700">Excluir laudista</h2>
          <p className="mb-3 text-sm text-slate-500">Só é possível excluir quem não tem nenhum atendimento. Se já tem histórico, desmarque &ldquo;Ativo&rdquo; em Editar cadastro.</p>
          <ExcluirCadastro acao={excluirLaudista} id={l.id} mensagem={`Excluir ${l.nome} de vez?`} />
        </section>
      )}
    </div>
  );
}
