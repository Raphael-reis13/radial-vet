import Link from "next/link";
import { SeletorData } from "@/components/calendario";
import { notFound } from "next/navigation";
import { brl } from "@/lib/precos";
import { dataBR, exigirUsuario, hojeISO } from "@/lib/dados";
import { contasUsadas } from "@/lib/contas";
import { descricaoPagamento } from "@/lib/pagamento";
import { BotaoPagamento, ListaContas } from "../../atendimentos/pagamento";
import { COR_FECHAMENTO, carregarFechamento, descricaoExame, nomeMes, observacaoLinha, STATUS_FECHAMENTO } from "@/lib/fechamento";
import { FormAcao } from "@/components/form-acao";
import { BotaoExcluir } from "@/components/botao-excluir";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { incluirNovos, reabrirFechamento, salvarFechamento } from "../acoes";
import { EnviarFechamento } from "./enviar";
import { SeletorFormas } from "../seletor-formas";
import { lerFormas, paramFormas, textoFormas } from "@/lib/forma-cobranca";

export default async function DetalheFechamento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pg?: string }> }) {
  const { id } = await params;
  const { pg } = await searchParams;
  const d = await carregarFechamento(id);
  if (!d) notFound();
  const { fechamento: f, clinica, config, atendimentos, total, projecoes, naoIncluidos, pagamento } = d;
  const formas = lerFormas(pg, config);
  const consultaPg = `?pg=${paramFormas(formas)}`;
  const semDados = [...(config.chave_pix?.trim() ? [] : (["pix"] as const)), ...(config.dados_bancarios?.trim() ? [] : (["transferencia"] as const))];
  const { supabase } = await exigirUsuario();
  const contas = await contasUsadas(supabase);
  const hoje = hojeISO();
  // o que o fechamento deveria receber = total menos o que a clínica já tinha pago atendimento por atendimento
  const diferenca = f.status === "pago" && f.valor_pago !== null ? Number(f.valor_pago) - pagamento.esperadoNoFechamento : 0;
  const vencido = f.status !== "pago" && f.data_vencimento && f.data_vencimento < hojeISO();

  return (
    <div className="space-y-4">
      <Link href={`/fechamentos?mes=${f.mes}`} className="text-sm text-turquesa hover:underline">← Fechamento de {nomeMes(f.mes)}</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-marinho">{clinica.nome}</h1>
          <p className="text-sm text-slate-500">{nomeMes(f.mes)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`selo ${COR_FECHAMENTO[f.status]}`}>{STATUS_FECHAMENTO[f.status]}</span>
          {vencido && <span className="selo bg-red-100 text-red-700">Vencido</span>}
          <a href={`/fechamentos/${f.id}/pdf${consultaPg}`} target="_blank" className="btn-primario">⬇ PDF</a>
          <a href={`/fechamentos/${f.id}/excel${consultaPg}`} className="btn-secundario">⬇ Excel</a>
        </div>
      </div>

      {naoIncluidos > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <span><b>{naoIncluidos}</b> atendimento(s) desta clínica neste mês foram lançados depois do fechamento e ainda não estão no total.</span>
          <form action={incluirNovos}>
            <input type="hidden" name="id" value={f.id} />
            <button className="btn-secundario">Incluir no fechamento</button>
          </form>
        </div>
      )}

      <ListaContas contas={contas} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="card"><div className="rotulo">Atendimentos</div><div className="text-xl font-bold">{atendimentos.length}</div><div className="text-xs text-slate-400">{projecoes} projeções</div></div>
        <div className="card"><div className="rotulo">Total do mês</div><div className="text-xl font-bold text-marinho">{brl(total)}</div></div>
        <div className="card"><div className="rotulo">Já pago</div><div className="text-xl font-bold text-emerald-700">{brl(pagamento.pago)}</div><div className="text-xs text-slate-400">{pagamento.qtdPagos} de {atendimentos.length} atendimentos</div></div>
        <div className="card"><div className="rotulo">A cobrar (pendente)</div><div className={`text-xl font-bold ${pagamento.pendente > 0 ? "text-amber-700" : "text-emerald-700"}`}>{brl(pagamento.pendente)}</div><div className="text-xs text-slate-400">total − já pago</div></div>
        <div className="card"><div className="rotulo">Vencimento</div><div className={`text-xl font-bold ${vencido ? "text-red-600" : ""}`}>{f.data_vencimento ? dataBR(f.data_vencimento) : "—"}</div>{clinica.condicao_pagamento && <div className="text-xs text-slate-400">{clinica.condicao_pagamento}</div>}</div>
      </div>
      {f.status === "pago" && (
        <p className="text-sm text-slate-600">
          Pago em <b>{dataBR(f.data_pagamento)}</b>: {brl(f.valor_pago)}
          {Math.abs(diferenca) > 0.005 && <span className="ml-1 font-semibold text-amber-700">(diferença de {brl(diferenca)} em relação ao total)</span>}
        </p>
      )}

      <div className="card"><SeletorFormas atuais={formas} semDados={semDados} /></div>

      <EnviarFechamento
        id={f.id} clinica={clinica.nome} mes={nomeMes(f.mes)} total={brl(pagamento.pendente > 0 && pagamento.pago > 0 ? pagamento.pendente : total)}
        totalRotulo={pagamento.pendente > 0 && pagamento.pago > 0 ? "Total pendente" : "Total"}
        vencimento={f.data_vencimento ? dataBR(f.data_vencimento) : null}
        telefone={clinica.telefone} email={clinica.email} empresa={config.empresa_nome} comoPagar={pagamento.pendente > 0 ? textoFormas(formas, config) : []}
        pg={paramFormas(formas)} jaEnviado={f.status !== "rascunho"}
      />

      <section className="card">
        <h2 className="mb-3 font-bold text-marinho">Situação, nota fiscal e pagamento</h2>
        <FormAcao acao={salvarFechamento} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="id" value={f.id} />
          <div>
            <label className="rotulo">Situação</label>
            <select name="status" defaultValue={f.status} className="campo">
              {Object.entries(STATUS_FECHAMENTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div><label className="rotulo">Nº da nota fiscal</label><input name="numero_nf" defaultValue={f.numero_nf ?? ""} className="campo" /></div>
          <div><label className="rotulo">Data de envio da NF</label><SeletorData nome="data_envio_nf" valor={f.data_envio_nf ?? ""} /></div>
          <div><label className="rotulo">Vencimento</label><SeletorData nome="data_vencimento" valor={f.data_vencimento ?? ""} /></div>
          <div><label className="rotulo">Data do pagamento</label><SeletorData nome="data_pagamento" valor={f.data_pagamento ?? ""} /></div>
          <div><label className="rotulo">Valor pago (R$)</label><input type="number" step="0.01" min={0} name="valor_pago" defaultValue={f.valor_pago ?? ""} className="campo" /></div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="rotulo">Observações (aparecem no PDF)</label>
            <textarea name="observacoes" rows={2} defaultValue={f.observacoes ?? ""} className="campo" />
          </div>
        </FormAcao>
        <p className="mt-2 text-xs text-slate-400">Ao marcar &quot;NF emitida&quot; ou &quot;Pago&quot;, os atendimentos ainda pendentes mudam junto; os que já foram pagos antes continuam pagos, com a forma e a data deles. &quot;Pago&quot; sem valor usa só o que ainda estava pendente.</p>
      </section>

      <section className="card overflow-x-auto p-0">
        <table className="tabela">
          <thead><tr><th>Nº</th><th>Data</th><th>Pet / Tutor</th><th>Exame</th><th>Obs.</th><th>Pagamento</th><th className="text-right">Valor</th></tr></thead>
          <tbody>
            {atendimentos.map((a) => (
              <LinhaClicavel key={a.id} href={`/atendimentos/${a.id}`} className="hover:bg-slate-50">
                <td className="whitespace-nowrap text-xs text-slate-400">{a.numero ?? ""}</td>
                <td className="whitespace-nowrap"><Link href={`/atendimentos/${a.id}`} className="font-medium text-marinho hover:underline">{dataBR(a.data)}</Link></td>
                <td>{a.animal_nome} <span className="text-slate-400">/ {a.tutor_nome || "Não informado"}</span></td>
                <td className="whitespace-nowrap">{descricaoExame(a)}</td>
                <td className="text-xs text-slate-500">{observacaoLinha(a)}</td>
                <td className="whitespace-nowrap">
                  <BotaoPagamento id={a.id} nome={a.animal_nome} hoje={hoje} pago={a.status_cobranca === "pago"} viaFechamento={a.pago_via_fechamento}
                    dados={{ forma_pagamento: a.forma_pagamento, conta_recebimento: a.conta_recebimento, obs_pagamento: a.obs_pagamento, data_pagamento: a.data_pagamento }} />
                  {a.status_cobranca === "pago" && <span className="ml-1 text-xs text-slate-400">{descricaoPagamento(a)}</span>}
                </td>
                <td className="text-right font-semibold whitespace-nowrap">{brl(a.valor)}</td>
              </LinhaClicavel>
            ))}
            {atendimentos.length === 0 && <tr><td colSpan={7} className="text-center text-slate-400">Sem atendimentos neste fechamento.</td></tr>}
          </tbody>
          <tfoot>
            <tr><td colSpan={6} className="px-3 py-1 text-right text-sm font-bold">Total</td><td className="px-3 py-1 text-right font-bold text-marinho">{brl(total)}</td></tr>
            <tr><td colSpan={6} className="px-3 py-1 text-right text-sm text-slate-500">− Já pago</td><td className="px-3 py-1 text-right text-emerald-700">{brl(pagamento.pago)}</td></tr>
            <tr><td colSpan={6} className="px-3 py-1 text-right text-sm font-bold">= A cobrar (pendente)</td><td className="px-3 py-1 text-right font-bold text-amber-700">{brl(pagamento.pendente)}</td></tr>
          </tfoot>
        </table>
      </section>

      <form action={reabrirFechamento} className="pt-2">
        <input type="hidden" name="id" value={f.id} />
        <BotaoExcluir rotulo="Desfazer fechamento" mensagem="Os atendimentos voltam para 'em aberto' e a NF/pagamento deste fechamento se perdem. Confirma?" />
      </form>
    </div>
  );
}
