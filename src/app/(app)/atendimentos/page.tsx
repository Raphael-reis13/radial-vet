import Link from "next/link";
import { SeletorMes } from "@/components/calendario";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { listaParam, soUuids } from "@/lib/filtros";
import { dataBR, exigirUsuario, hojeISO, intervaloMes, STATUS_COBRANCA, type Atendimento } from "@/lib/dados";
import { FiltroMulti } from "@/components/filtro-multi";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { OpcoesAtendimento } from "./opcoes";
import { ListaContas } from "./pagamento";
import { contasUsadas } from "@/lib/contas";
import { rotuloNumero } from "@/lib/pagamento";
import { BotaoNovoAtendimento } from "../novo-atendimento";

type Filtros = { [k: string]: string | string[] | undefined };

const COR_COBRANCA: Record<string, string> = {
  aberto: "bg-amber-100 text-amber-800",
  fechado: "bg-sky-100 text-sky-800",
  nf_emitida: "bg-violet-100 text-violet-800",
  pago: "bg-emerald-100 text-emerald-800",
};

const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const dadosPagamento = (a: Atendimento) => ({
  forma_pagamento: a.forma_pagamento, conta_recebimento: a.conta_recebimento, obs_pagamento: a.obs_pagamento, data_pagamento: a.data_pagamento,
});

export default async function Atendimentos({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const mes = primeiro(f.mes) || hojeISO().slice(0, 7);
  const { inicio, fim } = intervaloMes(mes);
  const { supabase } = await exigirUsuario();

  // Cada filtro aceita vários valores marcados ao mesmo tempo; todos os filtros se acumulam (E).
  const fClinica = soUuids(listaParam(f.clinica));
  const fLaudistaBruto = listaParam(f.laudista);
  const fLaudista = soUuids(fLaudistaBruto);
  const fSemLaudista = fLaudistaBruto.includes("sem");
  const fCobranca = listaParam(f.cobranca).filter((x) => x in STATUS_COBRANCA);
  const fLaudo = listaParam(f.laudo).filter((x) => x === "pendente" || x === "enviado");
  const fExame = listaParam(f.exame).filter((x) => x === "raio_x" || x === "ecg");
  const soPlantao = primeiro(f.plantao) === "1";
  const busca = primeiro(f.busca)?.replace(/[%,()]/g, " ").trim();

  const montarConsulta = () => {
    let q = supabase
      .from("atendimentos")
      .select("*, clinicas(nome), laudistas(nome)")
      .gte("data", inicio)
      .lte("data", fim)
      .order("data", { ascending: false })
      .order("hora", { ascending: false, nullsFirst: false })
      .order("id");
    if (fClinica.length) q = q.in("clinica_id", fClinica);
    if (fLaudista.length && fSemLaudista) q = q.or(`laudista_id.is.null,laudista_id.in.(${fLaudista.join(",")})`);
    else if (fLaudista.length) q = q.in("laudista_id", fLaudista);
    else if (fSemLaudista) q = q.is("laudista_id", null);
    if (fCobranca.length) q = q.in("status_cobranca", fCobranca);
    if (fLaudo.length) q = q.in("laudo_status", fLaudo);
    if (fExame.length) q = q.in("tipo_exame", fExame);
    if (soPlantao) q = q.eq("plantao", true);
    if (busca) q = q.or(`animal_nome.ilike.%${busca}%,tutor_nome.ilike.%${busca}%${/^\d{1,9}$/.test(busca) ? `,numero.eq.${busca}` : ""}`);
    return q;
  };

  const hoje = hojeISO();
  const [data, { data: clinicas }, { data: laudistas }, contas] = await Promise.all([
    buscarTudo((de, ate) => montarConsulta().range(de, ate)),
    supabase.from("clinicas").select("id, nome").order("nome"),
    supabase.from("laudistas").select("id, nome").order("nome"),
    contasUsadas(supabase),
  ]);
  type Linha = Atendimento & { clinicas: { nome: string } | null; laudistas: { nome: string } | null };
  const lista = data as unknown as Linha[];
  const total = lista.reduce((s, a) => s + Number(a.valor), 0);
  const projecoes = lista.reduce((s, a) => s + a.projecoes, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-marinho">Atendimentos</h1>
        <BotaoNovoAtendimento className="btn-primario">+ Novo</BotaoNovoAtendimento>
      </div>
      <ListaContas contas={contas} />
      {primeiro(f.salvo) && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">Atendimento salvo.</p>}

      <form className="card grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <div>
          <label className="rotulo">Mês</label>
          <SeletorMes valor={mes} className="w-full" />
        </div>
        <FiltroMulti nome="clinica" rotulo="Clínica" todos="Todas" selecionados={fClinica}
          opcoes={(clinicas ?? []).map((c) => ({ valor: c.id, rotulo: c.nome }))} />
        <FiltroMulti nome="laudista" rotulo="Laudista" selecionados={fLaudistaBruto}
          opcoes={[{ valor: "sem", rotulo: "Sem laudista" }, ...(laudistas ?? []).map((l) => ({ valor: l.id, rotulo: l.nome }))]} />
        <FiltroMulti nome="cobranca" rotulo="Cobrança" todos="Todas" selecionados={fCobranca}
          opcoes={Object.entries(STATUS_COBRANCA).map(([valor, rotulo]) => ({ valor, rotulo }))} />
        <FiltroMulti nome="laudo" rotulo="Laudo" selecionados={fLaudo}
          opcoes={[{ valor: "pendente", rotulo: "Pendente" }, { valor: "enviado", rotulo: "Enviado" }]} />
        <FiltroMulti nome="exame" rotulo="Exame" selecionados={fExame}
          opcoes={[{ valor: "raio_x", rotulo: "Raio-X" }, { valor: "ecg", rotulo: "ECG" }]} />
        <div>
          <label className="rotulo">Buscar</label>
          <input name="busca" defaultValue={busca ?? ""} placeholder="Animal, tutor ou nº" className="campo" />
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm font-semibold">
          <input type="checkbox" name="plantao" value="1" defaultChecked={soPlantao} className="h-5 w-5 accent-turquesa" /> Só plantão
        </label>
        <div className="flex gap-2 sm:col-span-3 lg:col-span-4">
          <button className="btn-primario">Filtrar</button>
          <Link href="/atendimentos" className="btn-secundario">Limpar</Link>
        </div>
      </form>

      <div className="grid grid-cols-3 gap-3">
        <div className="card"><div className="rotulo">Atendimentos</div><div className="text-xl font-bold">{lista.length}</div></div>
        <div className="card"><div className="rotulo">Projeções</div><div className="text-xl font-bold">{projecoes}</div></div>
        <div className="card"><div className="rotulo">Total</div><div className="text-xl font-bold text-marinho">{brl(total)}</div></div>
      </div>

      {lista.length === 0 ? (
        <div className="card text-center text-slate-500">Nenhum atendimento encontrado.</div>
      ) : (
        <>
          {/* Celular: cartões (o cartão inteiro abre o atendimento; o ⋯ abre as opções) */}
          <ul className="space-y-2 md:hidden">
            {lista.map((a) => (
              <li key={a.id} className="relative">
                <Link href={`/atendimentos/${a.id}`} className="card block pr-12">
                  <div className="flex justify-between">
                    <span className="font-semibold">{a.numero ? <span className="mr-1 text-xs font-normal text-slate-400">{rotuloNumero(a.numero)}</span> : null}{a.animal_nome}{a.tutor_nome && <span className="font-normal text-slate-500"> / {a.tutor_nome}</span>}</span>
                    <span className="font-bold">{brl(a.valor)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                    <span>{dataBR(a.data)}</span>
                    <span>{a.clinicas?.nome}</span>
                    <span>{a.tipo_exame === "ecg" ? "ECG" : `${a.projecoes} proj.`}</span>
                    {a.plantao && <span className="font-semibold text-orange-600">Plantão</span>}
                    <span>{a.laudistas?.nome ?? "sem laudista"} · laudo {a.laudo_status}</span>
                    <span className={`selo ${COR_COBRANCA[a.status_cobranca]}`}>{STATUS_COBRANCA[a.status_cobranca]}</span>
                  </div>
                </Link>
                <div className="absolute right-2 bottom-2">
                  <OpcoesAtendimento id={a.id} nome={a.animal_nome} laudo={a.laudo_status} cobranca={a.status_cobranca} noFechamento={!!a.fechamento_id}
                    hoje={hoje} viaFechamento={a.pago_via_fechamento} pagamento={dadosPagamento(a)} />
                </div>
              </li>
            ))}
          </ul>

          {/* Computador: tabela (a linha inteira é clicável) */}
          <div className="card hidden overflow-x-auto p-0 md:block">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Nº</th><th>Data</th><th>Clínica</th><th>Pet / Tutor</th><th>Exame</th><th className="text-right">Valor</th>
                  <th>Laudista</th><th>Laudo</th><th>Cobrança</th><th />
                </tr>
              </thead>
              <tbody>
                {lista.map((a) => (
                  <LinhaClicavel key={a.id} href={`/atendimentos/${a.id}`} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap text-xs text-slate-400">{a.numero ?? ""}</td>
                    <td className="whitespace-nowrap font-medium text-marinho">
                      {dataBR(a.data)}
                      {a.hora && <span className="ml-1 text-xs font-normal text-slate-400">{a.hora.slice(0, 5)}</span>}
                    </td>
                    <td>{a.clinicas?.nome}</td>
                    <td>{a.animal_nome} <span className="text-slate-400">/ {a.tutor_nome || "Não informado"}</span></td>
                    <td className="whitespace-nowrap">
                      {a.tipo_exame === "ecg" ? "ECG" : `${a.projecoes} proj.`}
                      {a.plantao && <span className="selo ml-1 bg-orange-100 text-orange-700">Plantão</span>}
                    </td>
                    <td className="text-right font-semibold whitespace-nowrap">
                      {brl(a.valor)}{a.valor_ajustado && <span title={a.motivo_ajuste ?? "Valor ajustado"} className="ml-1 text-xs text-amber-600">*</span>}
                    </td>
                    <td>{a.laudistas?.nome ?? <span className="text-slate-400">—</span>}</td>
                    <td>
                      <span className={`selo ${a.laudo_status === "enviado" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                        {a.laudo_status === "enviado" ? "Enviado" : "Pendente"}
                      </span>
                    </td>
                    <td><span className={`selo ${COR_COBRANCA[a.status_cobranca]}`}>{STATUS_COBRANCA[a.status_cobranca]}</span></td>
                    <td className="text-right">
                      <OpcoesAtendimento id={a.id} nome={a.animal_nome} laudo={a.laudo_status} cobranca={a.status_cobranca} noFechamento={!!a.fechamento_id}
                    hoje={hoje} viaFechamento={a.pago_via_fechamento} pagamento={dadosPagamento(a)} />
                    </td>
                  </LinhaClicavel>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
