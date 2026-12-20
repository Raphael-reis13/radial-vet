"use client";

import { useState } from "react";
import { FormAcao } from "@/components/form-acao";
import { Modal, useFecharModal } from "@/components/modal";
import { SeletorData } from "@/components/calendario";
import { FORMAS_PAGAMENTO, descricaoPagamento } from "@/lib/pagamento";
import { desfazerPagamento, registrarPagamento } from "./acoes";

export type DadosPagamento = {
  forma_pagamento?: string | null;
  conta_recebimento?: string | null;
  obs_pagamento?: string | null;
  data_pagamento?: string | null;
};

/** Lista de contas já usadas (sugestões do campo "Conta que recebeu"). Renderize uma vez por página. */
export function ListaContas({ contas }: { contas: string[] }) {
  return <datalist id="contas-recebimento">{contas.map((c) => <option key={c} value={c} />)}</datalist>;
}

/** Campos do pagamento: forma, conta que recebeu, data e observações. Usados na janela e no formulário do atendimento. */
export function CamposPagamento({ inicial, hoje, obrigatorio = true }: { inicial?: DadosPagamento; hoje: string; obrigatorio?: boolean }) {
  return (
    <>
      <div>
        <label className="rotulo">Forma de pagamento{obrigatorio && <span className="text-red-500"> *</span>}</label>
        <select name="forma_pagamento" required={obrigatorio} className="campo" defaultValue={inicial?.forma_pagamento ?? ""}>
          <option value="">Selecione...</option>
          {FORMAS_PAGAMENTO.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Conta que recebeu</label>
        <input name="conta_recebimento" list="contas-recebimento" className="campo" placeholder="ex.: Nubank, Itaú, dinheiro em mãos"
          defaultValue={inicial?.conta_recebimento ?? ""} maxLength={80} />
      </div>
      <div>
        <label className="rotulo">Data do pagamento</label>
        <SeletorData nome="data_pagamento" valor={inicial?.data_pagamento ?? hoje} />
      </div>
      <div className="sm:col-span-full">
        <label className="rotulo">Observações do pagamento</label>
        <textarea name="obs_pagamento" rows={2} className="campo" placeholder="ex.: comprovante enviado, parcela 1 de 2"
          defaultValue={inicial?.obs_pagamento ?? ""} maxLength={300} />
      </div>
    </>
  );
}

type Props = {
  id: string;
  nome: string;
  hoje: string;
  pago: boolean;
  /** Quitado junto com o fechamento (não dá para desfazer por aqui). */
  viaFechamento?: boolean;
  dados?: DadosPagamento;
};

/** Conteúdo da janela: formulário para registrar o pagamento, ou os dados dele com a opção de desfazer. */
export function CorpoPagamento({ id, nome, hoje, pago, viaFechamento, dados }: Props) {
  const fechar = useFecharModal();
  if (pago) {
    const texto = descricaoPagamento({ status_cobranca: "pago", ...dados, pago_via_fechamento: viaFechamento });
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">✅ <b>{nome}</b> está pago{texto ? `: ${texto}` : ""}.</p>
        {dados?.obs_pagamento && <p className="text-sm text-slate-600">{dados.obs_pagamento}</p>}
        {viaFechamento ? (
          <p className="text-sm text-slate-500">Foi quitado junto com o fechamento do mês. Para mudar, altere a situação do fechamento.</p>
        ) : (
          <form action={async (f) => { await desfazerPagamento(f); fechar?.(); }}>
            <input type="hidden" name="id" value={id} />
            <button className="btn-secundario">Desfazer pagamento</button>
          </form>
        )}
      </div>
    );
  }
  return (
    <FormAcao acao={registrarPagamento} botao="Registrar pagamento" className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <CamposPagamento hoje={hoje} />
    </FormAcao>
  );
}

/** Botão que abre a janela de pagamento de um atendimento (vale também dentro de um fechamento). */
export function BotaoPagamento(p: Props & { classe?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}
        className={p.classe ?? (p.pago ? "selo bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "btn-secundario !px-2 !py-1 text-xs")}>
        {p.pago ? "Pago ✓" : "Registrar pagamento"}
      </button>
      <Modal aberto={aberto} onFechar={() => setAberto(false)} titulo={`Pagamento · ${p.nome}`} estreito>
        <CorpoPagamento {...p} />
      </Modal>
    </>
  );
}
