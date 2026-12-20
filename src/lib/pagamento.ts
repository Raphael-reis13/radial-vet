/** Formas de pagamento oferecidas ao registrar que um atendimento foi pago. */
export const FORMAS_PAGAMENTO = ["Pix", "Boleto", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Transferência", "Outro"] as const;

/** Número do atendimento como aparece na tela e no PDF ("Nº 12"). Vazio se ainda não existir (migração 014 pendente). */
export const rotuloNumero = (n: number | string | null | undefined) => (n === null || n === undefined || n === "" ? "" : `Nº ${n}`);

type DadosPagamento = {
  status_cobranca: string;
  forma_pagamento?: string | null;
  conta_recebimento?: string | null;
  data_pagamento?: string | null;
  pago_via_fechamento?: boolean | null;
};

const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** Texto curto do pagamento: "Pix · Conta Nubank · 12/12/2026". Vazio se não está pago. */
export function descricaoPagamento(a: DadosPagamento): string {
  if (a.status_cobranca !== "pago") return "";
  const partes = [
    a.forma_pagamento || (a.pago_via_fechamento ? "Junto com o fechamento" : null),
    a.conta_recebimento ? `Conta ${a.conta_recebimento}` : null,
    a.data_pagamento ? dataBR(a.data_pagamento) : null,
  ].filter(Boolean);
  return partes.join(" · ");
}

/** Situação para tabelas e PDF: "Pago" ou "Pendente". */
export const situacaoPagamento = (a: { status_cobranca: string }) => (a.status_cobranca === "pago" ? "Pago" : "Pendente");
