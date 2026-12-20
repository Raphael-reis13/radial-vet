import { test } from "node:test";
import assert from "node:assert/strict";
import { comparar, montarReceber, percentual, saldoCaixa, separarRecebido, totaisPagamento } from "./resumo.ts";

test("percentual do lucro sobre o faturamento", () => {
  assert.equal(percentual(624, 1000), "62,4%");
  assert.equal(percentual(-50, 1000), "-5,0%");
  assert.equal(percentual(0, 1000), "0,0%");
  assert.equal(percentual(100, 0), "—");
});

test("total, pagos e pendente (total − pagos = pendente)", () => {
  const r = totaisPagamento([
    { valor: 225, status_cobranca: "pago" },                           // pago antes, na hora
    { valor: "175", status_cobranca: "pago", pago_via_fechamento: true }, // quitado com o fechamento
    { valor: 125, status_cobranca: "fechado" },
    { valor: 125, status_cobranca: "nf_emitida" },
  ]);
  assert.deepEqual(r, { total: 650, pago: 400, pendente: 250, qtdPagos: 2, pagoAntes: 225, esperadoNoFechamento: 425 });
  assert.equal(totaisPagamento([]).pendente, 0);
});

test("separa o faturado em recebido e a receber", () => {
  const r = separarRecebido([
    { valor: 125, status_cobranca: "pago" },
    { valor: "175", status_cobranca: "aberto" },
    { valor: 225, status_cobranca: "fechado" },
  ]);
  assert.deepEqual(r, { recebido: 125, aReceber: 400 });
});

test("saldo de caixa: entrou menos o que saiu", () => {
  assert.equal(saldoCaixa({ entrou: 1000, repassesPagos: 240, despesasPagas: 300.5 }), 459.5);
  assert.equal(saldoCaixa({ entrou: 0, repassesPagos: 40, despesasPagas: 0 }), -40);
});

test("comparação com o mês anterior", () => {
  assert.deepEqual(comparar(1120, 1000), { diferenca: 120, percentual: 12 });
  assert.deepEqual(comparar(900, 1000), { diferenca: -100, percentual: -10 });
  assert.deepEqual(comparar(500, 0), { diferenca: 500, percentual: null });
});

test("quem deve: vencidos primeiro, soma por clínica e avulsos por último", () => {
  const clinicas = [{ id: "a", nome: "Vetcenter", condicao_pagamento: "Boleto" }, { id: "b", nome: "Petlar" }, { id: "c", nome: "Domiciliar" }];
  const r = montarReceber(
    [
      { id: "f1", clinica_id: "a", mes: "2026-11", status: "nf_emitida", numero_nf: "10", data_vencimento: "2026-12-15", total: 720 },
      { id: "f2", clinica_id: "b", mes: "2026-12", status: "enviado", numero_nf: null, data_vencimento: "2027-01-15", total: 540 },
      { id: "f3", clinica_id: "a", mes: "2026-12", status: "rascunho", numero_nf: null, data_vencimento: "2027-01-15", total: 0 },
    ],
    [{ clinica_id: "c", qtd: 2, total: 360 }, { clinica_id: "a", qtd: 1, total: 125 }],
    clinicas,
    "2026-12-20",
  );
  assert.deepEqual(r.linhas.map((l) => l.chave), ["f-f1", "f-f2", "a-c", "a-a"]);
  assert.equal(r.linhas[0].vencido, true);
  assert.equal(r.linhas[0].temNF, true);
  assert.equal(r.linhas[0].condicao, "Boleto");
  assert.equal(r.total, 1745);
  assert.equal(r.vencido, 720);
  assert.deepEqual(r.porClinica.map((g) => [g.nome, g.total]), [["Vetcenter", 845], ["Petlar", 540], ["Domiciliar", 360]]);
});
