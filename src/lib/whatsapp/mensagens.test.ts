import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { chaveNumero, mesmoNumero } from "./numero.ts";
import { assinaturaValida } from "./assinatura.ts";
import { acharPorNome, comandoSimples, normalizar } from "./texto.ts";
import { camposFaltando, rascunhoVazio, textoConfirmacao } from "./rascunho.ts";

test("número: com e sem o nono dígito são o mesmo (caso real da Meta)", () => {
  assert.ok(mesmoNumero("5531989155575", "553189155575"));
  assert.ok(mesmoNumero("+55 (31) 98915-5575", "553189155575"));
  assert.ok(!mesmoNumero("5531989155575", "5531989155576"));
  assert.ok(!mesmoNumero("5531989155575", "5511989155575"));
  assert.equal(chaveNumero(""), "");
});

test("assinatura da Meta: aceita a correta, rejeita a errada ou ausente", () => {
  const corpo = '{"a":1}';
  const ok = "sha256=" + createHmac("sha256", "segredo").update(corpo).digest("hex");
  assert.ok(assinaturaValida(corpo, ok, "segredo"));
  assert.ok(!assinaturaValida(corpo, ok, "outro"));
  assert.ok(!assinaturaValida(corpo + " ", ok, "segredo"));
  assert.ok(!assinaturaValida(corpo, null, "segredo"));
  assert.ok(!assinaturaValida(corpo, "sha256=abc", "segredo"));
  assert.ok(!assinaturaValida(corpo, ok, ""));
});

test("comandos simples", () => {
  assert.equal(comandoSimples("Sim!"), "sim");
  assert.equal(comandoSimples("NÃO"), "nao");
  assert.equal(comandoSimples("Resumo hoje"), "resumo_dia");
  assert.equal(comandoSimples("resumo mês"), "resumo_mes");
  assert.equal(comandoSimples("Vetcenter, Thor, 3 projeções"), null);
  assert.equal(normalizar("  Marina!! "), "marina");
});

test("achar cadastro pelo nome falado", () => {
  const clinicas = [{ id: "1", nome: "Vetcenter" }, { id: "2", nome: "Petlar" }, { id: "3", nome: "Clínica Belo Horizonte" }, { id: "4", nome: "Vetmed" }];
  assert.deepEqual(acharPorNome(clinicas, "vetcenter"), { tipo: "ok", id: "1", nome: "Vetcenter" });
  assert.deepEqual(acharPorNome(clinicas, "Vet Center"), { tipo: "ok", id: "1", nome: "Vetcenter" });
  assert.deepEqual(acharPorNome(clinicas, "belo horizonte"), { tipo: "ok", id: "3", nome: "Clínica Belo Horizonte" });
  assert.equal(acharPorNome(clinicas, "xyz").tipo, "nenhum");
  assert.equal(acharPorNome(clinicas, null).tipo, "nenhum");
  const amb = acharPorNome([{ id: "a", nome: "Vet Norte" }, { id: "b", nome: "Vet Sul" }], "vet");
  assert.equal(amb.tipo, "ambiguo");
});

test("rascunho: o que falta e o texto de confirmação", () => {
  const r = rascunhoVazio();
  assert.deepEqual(camposFaltando(r), ["clínica", "nome do animal", "número de projeções"]);
  r.clinica_id = "1"; r.clinica_nome = "Vetcenter"; r.animal = "Thor"; r.projecoes = 3; r.tutor = "Douglas";
  assert.deepEqual(camposFaltando(r), []);
  const t = textoConfirmacao(r, 225, "2026-12-11");
  assert.match(t, /Vetcenter/);
  assert.match(t, /R\$\s?225,00/);
  assert.match(t, /SIM/);
  r.tipo_exame = "ecg"; r.projecoes = null;
  assert.deepEqual(camposFaltando(r), []);
});
