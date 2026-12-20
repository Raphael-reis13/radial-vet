import { test } from "node:test";
import assert from "node:assert/strict";
import { blocosDeForma, lerFormas, paramFormas, textoFormas } from "./forma-cobranca.ts";

const empresa = { chave_pix: " 12.345.678/0001-90 ", dados_bancarios: "Banco Inter (077)\nAg. 0001  Conta 123-4\n\nRadial Vet LTDA" };

test("sem escolha, oferece o que está cadastrado", () => {
  assert.deepEqual(lerFormas(undefined, empresa), ["pix", "transferencia"]);
  assert.deepEqual(lerFormas(null, { chave_pix: "x" }), ["pix"]);
  assert.deepEqual(lerFormas("", {}), []);
});

test("escolha da tela: ordem fixa, ignora lixo, 'nenhuma' limpa", () => {
  assert.deepEqual(lerFormas("boleto,pix,abc", empresa), ["pix", "boleto"]);
  assert.deepEqual(lerFormas("nenhuma", empresa), []);
  assert.equal(paramFormas([]), "nenhuma");
  assert.equal(paramFormas(["pix", "boleto"]), "pix,boleto");
});

test("blocos: forma sem dados fica de fora", () => {
  const b = blocosDeForma(["pix", "transferencia", "boleto"], empresa);
  assert.deepEqual(b.map((x) => x.forma), ["pix", "transferencia", "boleto"]);
  assert.deepEqual(b[0].linhas, ["12.345.678/0001-90"]);
  assert.deepEqual(b[1].linhas, ["Banco Inter (077)", "Ag. 0001  Conta 123-4", "Radial Vet LTDA"]);
  assert.deepEqual(blocosDeForma(["pix", "transferencia"], {}), []);
  assert.deepEqual(textoFormas(["pix"], empresa), ["Pix: 12.345.678/0001-90"]);
});
