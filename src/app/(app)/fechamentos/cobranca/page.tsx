import Link from "next/link";
import { SeletorMes } from "@/components/calendario";
import { brl } from "@/lib/precos";
import { dataBR, exigirUsuario, hojeISO } from "@/lib/dados";
import { descricaoPagamento } from "@/lib/pagamento";
import { lerFormas, paramFormas } from "@/lib/forma-cobranca";
import { SeletorFormas } from "../seletor-formas";
import { carregarPrevia, descricaoExame, mesValido, nomeMes, observacaoLinha, STATUS_FECHAMENTO } from "@/lib/fechamento";

export default async function Cobranca({ searchParams }: { searchParams: Promise<{ clinica?: string; mes?: string; pg?: string }> }) {
  const { clinica: clinicaId, mes: mesParam, pg } = await searchParams;
  const mes = mesValido(mesParam) ? mesParam : hojeISO().slice(0, 7);
  const { supabase } = await exigirUsuario();
  const { data: clinicas } = await supabase.from("clinicas").select("id, nome").eq("ativo", true).order("nome");
  const dados = clinicaId ? await carregarPrevia(clinicaId, mes) : null;
  const formas = dados ? lerFormas(pg, dados.config) : [];
  const semDados = dados ? [...(dados.config.chave_pix?.trim() ? [] : (["pix"] as const)), ...(dados.config.dados_bancarios?.trim() ? [] : (["transferencia"] as const))] : [];
  const query = `clinica=${clinicaId ?? ""}&mes=${mes}&pg=${paramFormas(formas)}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/fechamentos?mes=${mes}`} className="text-sm text-slate-500 hover:underline">← Fechamento</Link>
          <h1 className="text-2xl font-bold text-marinho">Cobrança por clínica</h1>
          <p className="text-sm text-slate-500">Veja e baixe o relatório de uma clínica a qualquer momento, sem precisar fechar o mês antes.</p>
        </div>
        <SeletorMes valor={mes} auto />
      </div>

      <form className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="mes" value={mes} />
        <div className="min-w-60 flex-1">
          <label className="rotulo">Clínica</label>
          <select name="clinica" className="campo" defaultValue={clinicaId ?? ""} required>
            <option value="" disabled>Escolha a clínica</option>
            {(clinicas ?? []).map((c) => <option key={c.id} value={c.id as string}>{c.nome as string}</option>)}
          </select>
        </div>
        <button className="btn-primario h-[42px]">Ver relatório</button>
      </form>

      {clinicaId && !dados && <p className="card text-slate-500">Clínica não encontrada.</p>}

      {dados && (
        <section className="card space-y-3 p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 pb-0">
            <div>
              <h2 className="text-lg font-bold text-marinho">{dados.clinica.nome} · {nomeMes(mes)}</h2>
              <p className="text-xs text-slate-400">
                {dados.previa
                  ? "Prévia: o mês ainda não foi fechado. Use para conferir antes de fechar."
                  : <>Mês já fechado ({STATUS_FECHAMENTO[dados.fechamento.status]}). <Link href={`/fechamentos/${dados.fechamento.id}`} className="text-turquesa hover:underline">Abrir fechamento</Link></>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`/fechamentos/cobranca/pdf?${query}`} target="_blank" className="btn-primario">PDF</a>
              <a href={`/fechamentos/cobranca/excel?${query}`} className="btn-secundario">⬇ Excel</a>
              {dados.previa && dados.atendimentos.length > 0 && <Link href={`/fechamentos?mes=${mes}`} className="btn-secundario">Ir para o fechamento</Link>}
            </div>
          </div>

          <div className="px-4"><SeletorFormas atuais={formas} semDados={semDados} /></div>

          {dados.atendimentos.length === 0 ? (
            <p className="p-4 pt-0 text-sm text-slate-500">Nenhum atendimento desta clínica em {nomeMes(mes)}.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Nº</th><th>Data</th><th>Pet / Tutor</th><th>Exame</th><th>Obs.</th><th>Pagamento</th><th className="text-right">Valor</th></tr></thead>
                <tbody>
                  {dados.atendimentos.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap text-xs text-slate-400">{a.numero ?? ""}</td>
                      <td className="whitespace-nowrap">{dataBR(a.data)}</td>
                      <td>{a.animal_nome} <span className="text-slate-400">/ {a.tutor_nome || "Não informado"}</span></td>
                      <td className="whitespace-nowrap">{descricaoExame(a)}</td>
                      <td className="text-xs text-slate-500">{observacaoLinha(a)}</td>
                      <td className="whitespace-nowrap">
                        {a.status_cobranca === "pago"
                          ? <><span className="selo bg-emerald-100 text-emerald-800">Pago</span> <span className="text-xs text-slate-400">{descricaoPagamento(a)}</span></>
                          : <span className="selo bg-amber-100 text-amber-800">Pendente</span>}
                      </td>
                      <td className="whitespace-nowrap text-right font-semibold">{brl(a.valor)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6} className="px-3 py-1 text-right text-sm font-bold">Total · {dados.atendimentos.length} atendimento(s) · {dados.projecoes} projeção(ões)</td>
                    <td className="px-3 py-1 text-right font-bold text-marinho">{brl(dados.total)}</td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="px-3 py-1 text-right text-sm text-slate-500">− Já pago ({dados.pagamento.qtdPagos})</td>
                    <td className="px-3 py-1 text-right text-emerald-700">{brl(dados.pagamento.pago)}</td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="px-3 py-1 text-right text-sm font-bold">= A cobrar (pendente)</td>
                    <td className="px-3 py-1 text-right font-bold text-amber-700">{brl(dados.pagamento.pendente)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
