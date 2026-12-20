"use client";

import Link from "next/link";
import { useState } from "react";
import { Modal, useFecharModal } from "@/components/modal";
import { BotaoExcluir } from "@/components/botao-excluir";
import { alterarCobranca, alterarLaudo, excluirAtendimento } from "./acoes";
import { CorpoPagamento, type DadosPagamento } from "./pagamento";

export type PropsOpcoes = {
  id: string; nome: string; laudo: string; cobranca: string; noFechamento: boolean;
  hoje: string; viaFechamento?: boolean; pagamento?: DadosPagamento;
};

const COBRANCA: Record<string, string> = { aberto: "Em aberto", fechado: "Fechado", nf_emitida: "NF emitida", pago: "Pago" };

function Corpo({ id, nome, laudo, cobranca, noFechamento, hoje, viaFechamento, pagamento }: PropsOpcoes) {
  const fechar = useFecharModal();
  const executar = (acao: (f: FormData) => Promise<void>) => async (f: FormData) => {
    await acao(f);
    fechar?.();
  };
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="rotulo !mb-0">Laudo</h3>
          <span className={`selo ${laudo === "enviado" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{laudo === "enviado" ? "Enviado" : "Pendente"}</span>
        </div>
        <form action={executar(alterarLaudo)}>
          <input type="hidden" name="id" value={id} />
          {laudo === "enviado"
            ? <button name="status" value="pendente" className="btn-secundario">Voltar para pendente</button>
            : <button name="status" value="enviado" className="btn-primario">Marcar como enviado</button>}
        </form>
      </section>

      <hr className="border-slate-100" />

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="rotulo !mb-0">Cobrança</h3>
          <span className="selo bg-slate-100 text-slate-700">{COBRANCA[cobranca]}</span>
        </div>
        <CorpoPagamento id={id} nome={nome} hoje={hoje} pago={cobranca === "pago"} viaFechamento={viaFechamento} dados={pagamento} />
        {noFechamento ? (
          <p className="rounded-lg bg-slate-50 p-3 text-right text-sm text-slate-500">
            Este atendimento está num fechamento do mês: a situação (NF emitida, pago do mês...) muda pelo fechamento. O pagamento individual vale mesmo assim.
          </p>
        ) : cobranca !== "pago" && (
          <form action={executar(alterarCobranca)} className="flex flex-wrap justify-end gap-2">
            <input type="hidden" name="id" value={id} />
            {Object.entries(COBRANCA).filter(([k]) => k !== cobranca && k !== "pago").map(([k, v]) => (
              <button key={k} name="status" value={k} className="btn-secundario">{v}</button>
            ))}
          </form>
        )}
      </section>

      <hr className="border-slate-100" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <form action={executar(excluirAtendimento)}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="modal" value="1" />
          <BotaoExcluir mensagem={`Excluir o atendimento de ${nome}?`} />
        </form>
        <Link href={`/atendimentos/${id}`} className="btn-secundario ml-auto">Abrir / editar todos os dados</Link>
      </div>
    </div>
  );
}

/** Botão "⋯" da linha: abre uma janela com ações rápidas (status do laudo e da cobrança). */
export function OpcoesAtendimento(props: PropsOpcoes) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} title="Opções" aria-label={`Opções de ${props.nome}`}
        className="rounded-lg px-2 py-1 text-lg leading-none text-slate-500 hover:bg-slate-100">⋯</button>
      <Modal aberto={aberto} onFechar={() => setAberto(false)} titulo={props.nome} estreito>
        <Corpo {...props} />
      </Modal>
    </>
  );
}
