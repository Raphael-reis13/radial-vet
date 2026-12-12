// Rodar com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularValor, tabelaDaClinica } from "./precos.ts";

const padrao = { preco_1: 125, preco_2: 175, preco_3: 225, preco_extra: 50, preco_ecg: 110 };
const t = tabelaDaClinica(padrao);

test("tabela padrão: 1, 2 e 3 projeções", () => {
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 1, plantao: false, tabela: t }), 125);
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 2, plantao: false, tabela: t }), 175);
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 3, plantao: false, tabela: t }), 225);
});

test("projeções extras: + R$ 50 cada a partir da 4ª", () => {
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 4, plantao: false, tabela: t }), 275);
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 5, plantao: false, tabela: t }), 325);
});

test("ECG = R$ 110, independente de projeções", () => {
  assert.equal(calcularValor({ tipo: "ecg", projecoes: 0, plantao: false, tabela: t }), 110);
});

test("plantão = dobro", () => {
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 2, plantao: true, tabela: t }), 350);
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 4, plantao: true, tabela: t }), 550);
  assert.equal(calcularValor({ tipo: "ecg", projecoes: 0, plantao: true, tabela: t }), 220);
});

test("plano não é cobrado", () => {
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 3, plantao: false, plano: true, tabela: t }), 0);
});

test("tabela especial da clínica substitui só os campos preenchidos", () => {
  const esp = tabelaDaClinica(padrao, { preco_1: 100, preco_2: 140, preco_3: "200", preco_extra: null, preco_ecg: "" });
  assert.deepEqual(esp, { preco_1: 100, preco_2: 140, preco_3: 200, preco_extra: 50, preco_ecg: 110 });
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 2, plantao: true, tabela: esp }), 280);
});

test("zero projeções em raio-x = 0", () => {
  assert.equal(calcularValor({ tipo: "raio_x", projecoes: 0, plantao: false, tabela: t }), 0);
});
