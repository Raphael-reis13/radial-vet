import { test } from "node:test";
import assert from "node:assert/strict";
import { descricaoPagamento, rotuloNumero, situacaoPagamento } from "./pagamento.ts";

test("descrição do pagamento", () => {
  assert.equal(descricaoPagamento({ status_cobranca: "aberto" }), "");
  assert.equal(
    descricaoPagamento({ status_cobranca: "pago", forma_pagamento: "Pix", conta_recebimento: "Nubank", data_pagamento: "2026-12-12" }),
    "Pix · Conta Nubank · 12/12/2026",
  );
  assert.equal(descricaoPagamento({ status_cobranca: "pago", pago_via_fechamento: true, data_pagamento: "2026-12-15" }), "Junto com o fechamento · 15/12/2026");
  assert.equal(descricaoPagamento({ status_cobranca: "pago" }), "");
});

test("número e situação", () => {
  assert.equal(rotuloNumero(12), "Nº 12");
  assert.equal(rotuloNumero(null), "");
  assert.equal(situacaoPagamento({ status_cobranca: "pago" }), "Pago");
  assert.equal(situacaoPagamento({ status_cobranca: "nf_emitida" }), "Pendente");
});
