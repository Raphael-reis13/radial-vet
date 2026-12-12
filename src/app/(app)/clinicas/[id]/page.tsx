import Link from "next/link";
import { notFound } from "next/navigation";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { carregarConfig, dataBR, exigirUsuario, hojeISO, intervaloMes, STATUS_COBRANCA, type Clinica } from "@/lib/dados";
import { COR_FECHAMENTO, mesValido, nomeMes, STATUS_FECHAMENTO, type Fechamento } from "@/lib/fechamento";
import { SeletorMes } from "@/components/calendario";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { ExcluirCadastro } from "@/components/excluir-cadastro";
import { FormClinica } from "../form-clinica";
import { excluirClinica } from "../../cadastros-acoes";

type Linha = {
  id: string; data: string; animal_nome: string; tutor_nome: string | null; tipo_exame: "raio_x" | "ecg"; projecoes: number;
  plantao: boolean; valor: number; valor_laudo: number; status_cobranca: "aberto" | "fechado" | "nf_emitida" | "pago";
};

export default async function ResumoClinica({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mes?: string }> }) {
  const { id } = await params;
  const { mes: mesParam } = await searchParams;
  const mes = mesValido(mesParam) ? mesParam : hojeISO().slice(0, 7);
  const { inicio, fim } = intervaloMes(mes);
  const { supabase, perfil } = await exigirUsuario();

  const [config, { data }, doMes, { data: fech }, { data: abertos }] = await Promise.all([
    carregarConfig(),
    supabase.from("clinicas").select("*").eq("id", id).maybeSingle(),
    buscarTudo((a, b) =>
      supabase.from("atendimentos").select("id, data, animal_nome, tutor_nome, tipo_exame, projecoes, plantao, valor, valor_laudo, status_cobranca")
        .eq("clinica_id", id).gte("data", inicio).lte("data", fim).order("data", { ascending: false }).order("id").range(a, b),
    ),
    supabase.from("fechamentos").select("*").eq("clinica_id", id).eq("mes", mes).maybeSingle(),
    supabase.from("atendimentos").select("valor").eq("clinica_id", id).neq("status_cobranca", "pago").limit(5000),
  ]);
  if (!data) notFound();
  const c = data as Clinica;
  const lista = doMes as unknown as Linha[];
  const fechamento = fech as Fechamento | null;

  const faturado = lista.reduce((s, a) => s + Number(a.valor), 0);
  const projecoes = lista.reduce((s, a) => s + a.projecoes, 0);
  const plantoes = lista.filter((a) => a.plantao).length;
  const ecgs = lista.filter((a) => a.tipo_exame === "ecg").length;
  const aReceber = (abertos ?? []).reduce((s, a) => s + Number(a.valor), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/clinicas" className="text-sm text-slate-500 hover:underline">← Clínicas</Link>
          <h1 className="text-2xl font-bold text-marinho">
            {c.nome} {!c.ativo && <span className="text-sm font-normal text-slate-500">(inativa)</span>}
            {c.tipo === "domiciliar" && <span className="selo ml-2 bg-sky-100 text-sky-800">Domiciliar</span>}
          </h1>
          <p className="text-sm text-slate-500">{[c.responsavel, c.telefone, c.email].filter(Boolean).join(" · ") || "Sem contato cadastrado"}</p>
          {c.condicao_pagamento && <p className="text-sm text-slate-500">Paga: <b className="text-slate-700">{c.condicao_pagamento}</b></p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeletorMes valor={mes} auto />
          <Link href={`/atendimentos?clinica=${c.id}&mes=${mes}`} className="btn-secundario">Ver atendimentos</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><div className="rotulo">Atendimentos em {nomeMes(mes)}</div><div className="text-xl font-bold">{lista.length}</div><div className="text-xs text-slate-400">{projecoes} projeções · {ecgs} ECG · {plantoes} plantão</div></div>
        <div className="card"><div className="rotulo">Faturado no mês</div><div className="text-xl font-bold text-marinho">{brl(faturado)}</div></div>
        <div className="card"><div className="rotulo">A receber (todos os meses)</div><div className="text-xl font-bold text-amber-700">{brl(aReceber)}</div></div>
        <Link href={fechamento ? `/fechamentos/${fechamento.id}` : `/fechamentos?mes=${mes}`} className="card block transition hover:border-turquesa">
          <div className="rotulo">Fechamento do mês →</div>
          {fechamento
            ? <span className={`selo ${COR_FECHAMENTO[fechamento.status]}`}>{STATUS_FECHAMENTO[fechamento.status]}</span>
            : <span className="text-sm text-slate-500">Ainda não fechado</span>}
        </Link>
      </div>

      <section className="card p-0">
        <h2 className="p-4 pb-2 font-bold text-marinho">Atendimentos do mês</h2>
        {lista.length === 0 ? (
          <p className="p-4 pt-0 text-sm text-slate-500">Nenhum atendimento em {nomeMes(mes)}.</p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="tabela">
              <thead><tr><th>Data</th><th>Animal</th><th>Tutor</th><th>Exame</th><th>Cobrança</th><th className="text-right">Valor</th><th className="text-right">Laudista</th><th className="text-right">Fica</th></tr></thead>
              <tbody>
                {lista.map((a) => (
                  <LinhaClicavel key={a.id} href={`/atendimentos/${a.id}`} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap">{dataBR(a.data)}</td>
                    <td className="font-semibold">{a.animal_nome}</td>
                    <td className="text-slate-500">{a.tutor_nome || "Não informado"}</td>
                    <td>{a.tipo_exame === "ecg" ? "ECG" : `${a.projecoes} proj.`}{a.plantao && <span className="selo ml-1 bg-orange-100 text-orange-700">Plantão</span>}</td>
                    <td>{STATUS_COBRANCA[a.status_cobranca]}</td>
                    <td className="text-right font-semibold whitespace-nowrap">{brl(a.valor)}</td>
                    <td className="text-right whitespace-nowrap text-slate-500">{brl(a.valor_laudo)}</td>
                    <td className="text-right whitespace-nowrap font-semibold text-emerald-700">{brl(Number(a.valor) - Number(a.valor_laudo))}</td>
                  </LinhaClicavel>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <details className="card">
        <summary className="cursor-pointer font-bold text-marinho">Editar cadastro e tabela de preços</summary>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <FormClinica clinica={c} config={config} />
        </div>
      </details>

      {perfil?.papel === "admin" && (
        <section className="card border-red-200">
          <h2 className="mb-1 font-bold text-red-700">Excluir clínica</h2>
          <p className="mb-3 text-sm text-slate-500">Só é possível excluir clínica sem atendimentos nem fechamentos. Se já tem histórico, desmarque &ldquo;Clínica ativa&rdquo; em Editar cadastro.</p>
          <ExcluirCadastro acao={excluirClinica} id={c.id} mensagem={`Excluir a clínica ${c.nome} de vez?`} />
        </section>
      )}
    </div>
  );
}
