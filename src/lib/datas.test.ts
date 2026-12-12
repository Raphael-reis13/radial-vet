import { test } from "node:test";
import assert from "node:assert/strict";
import { somarMeses, vencimentoPadrao } from "./datas.ts";

test("somarMeses mantém o dia", () => {
  assert.equal(somarMeses("2026-01-15", 1), "2026-02-15");
  assert.equal(somarMeses("2026-11-10", 3), "2027-02-10");
});

test("somarMeses: dia 31 vira o último dia do mês curto", () => {
  assert.equal(somarMeses("2026-01-31", 1), "2026-02-28");
  assert.equal(somarMeses("2026-01-31", 2), "2026-03-31");
  assert.equal(somarMeses("2028-01-31", 1), "2028-02-29");
});

test("vencimento padrão: dia configurado do mês seguinte (máx. 28)", () => {
  assert.equal(vencimentoPadrao("2026-12", 15), "2027-01-15");
  assert.equal(vencimentoPadrao("2026-11", null), "2026-12-15");
  assert.equal(vencimentoPadrao("2026-01", 31), "2026-02-28");
});
