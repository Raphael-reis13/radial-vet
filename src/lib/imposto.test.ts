import { test } from "node:test";
import assert from "node:assert/strict";
import { aliquotaEfetiva, calcularRbt12, estimarImposto } from "./imposto.ts";

test("Anexo III: até 180 mil é 6%", () => {
  assert.equal(aliquotaEfetiva("3", 0), 6);
  assert.equal(aliquotaEfetiva("3", 120_000), 6);
});

test("Anexo III: 360 mil dá 11,2% nominal menos a parcela (8,6%)", () => {
  assert.ok(Math.abs(aliquotaEfetiva("3", 360_000) - 8.6) < 1e-9);
});

test("Anexo V: 15,5% na primeira faixa", () => {
  assert.equal(aliquotaEfetiva("5", 100_000), 15.5);
});

test("empresa nova projeta o mês × 12", () => {
  assert.equal(calcularRbt12("2026-12", {}, "2026-12", 0, 10_000), 120_000);
});

test("média anterior preenche os meses antes do sistema", () => {
  assert.equal(calcularRbt12("2026-12", { "2026-11": 20_000 }, "2026-11", 10_000, 0), 11 * 10_000 + 20_000);
});

test("exemplo do contador: R$ 10.000 no Anexo III dá DAS 600 e INSS 286", () => {
  const r = estimarImposto({
    modo: "simples", anexo: "3", aliquotaFixa: 0, proLabore: 2600, mediaAnterior: 10_000,
    serie: {}, primeiroMes: "2026-12", faturadoPorMes: { "2026-12": 10_000 },
  });
  assert.ok(Math.abs(r.das - 600) < 1e-6);
  assert.ok(Math.abs(r.inss - 286) < 1e-6);
  assert.equal(r.alertaFatorR, true); // só o pró-labore dá 26%: o contador soma encargos da folha, então é só um aviso
});
