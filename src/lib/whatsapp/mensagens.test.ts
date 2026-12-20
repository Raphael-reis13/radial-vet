import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { chaveNumero, mesmoNumero } from "./numero.ts";
import { assinaturaValida } from "./assinatura.ts";
import { acharPorNome, comandoLaudo, comandoSimples, normalizar } from "./texto.ts";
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

test("comando de laudo enviado, por texto ou áudio transcrito", () => {
  assert.deepEqual(comandoLaudo("Enviei o laudo do atendimento 15"), { status: "enviado", numeros: [15] });
  assert.deepEqual(comandoLaudo("Enviei o laudo do atendimento 15."), { status: "enviado", numeros: [15] });
  assert.deepEqual(comandoLaudo("Mandei os laudos dos atendimentos 15, 16 e 17"), { status: "enviado", numeros: [15, 16, 17] });
  assert.deepEqual(comandoLaudo("laudo do atendimento número 8 enviado"), { status: "enviado", numeros: [8] });
  assert.deepEqual(comandoLaudo("laudo enviado 22"), { status: "enviado", numeros: [22] });
  assert.deepEqual(comandoLaudo("Laudo do atendimento 15 pendente"), { status: "pendente", numeros: [15] });
  // número que vem antes de outros números na frase: vale o que segue "atendimento"
  assert.deepEqual(comandoLaudo("Enviei o laudo do atendimento 15 às 14 horas"), { status: "enviado", numeros: [15] });
});

test("comando de laudo não confunde com lançamento de atendimento", () => {
  assert.equal(comandoLaudo("Vetcenter, Thor, 3 projeções, tórax, laudo Marina"), null);
  assert.equal(comandoLaudo("Vetcenter, Mel, gata, ECG, laudo enviado"), null);
  assert.equal(comandoLaudo("enviei o laudo"), null); // sem número
  assert.equal(comandoLaudo("atendimento 15"), null); // sem a palavra laudo
  assert.equal(comandoLaudo("laudo do atendimento 15"), null); // sem verbo de envio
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

test("rascunho: exige os mesmos campos da tela de novo atendimento", () => {
  const r = rascunhoVazio();
  assert.deepEqual(camposFaltando(r), ["clínica", "nome do animal", "espécie", "raça", "idade", "número de projeções", "região", "laudista"]);
  r.clinica_id = "1"; r.clinica_nome = "Vetcenter"; r.animal = "Thor"; r.projecoes = 3; r.tutor = "Douglas";
  assert.deepEqual(camposFaltando(r), ["espécie", "raça", "idade", "região", "laudista"]);
  r.especie = "Cão"; r.raca = "Poodle"; r.idade = "8 anos"; r.regiao = "Tórax"; r.laudista_id = "9"; r.laudista_nome = "Marina";
  assert.deepEqual(camposFaltando(r), []);
  const t = textoConfirmacao(r, 225, "2026-12-11");
  assert.match(t, /Vetcenter/);
  assert.match(t, /Poodle/);
  assert.match(t, /R\$\s?225,00/);
  assert.match(t, /SIM/);
  // ECG não exige projeções nem região
  r.tipo_exame = "ecg"; r.projecoes = null; r.regiao = null;
  assert.deepEqual(camposFaltando(r), []);
});

test("rascunho: pedido de complemento lista o que falta e as opções do cadastro", () => {
  const r = rascunhoVazio();
  r.clinica_dito = "Vetsul"; r.animal = "Thor"; r.tipo_exame = "ecg";
  const t = textoConfirmacao(r, null, "2026-12-11", { clinicas: ["Vetcenter", "Petlar"], laudistas: ["Marina"] });
  assert.match(t, /Ainda falta informar/);
  assert.match(t, /não encontrei "Vetsul"/);
  assert.match(t, /Clínicas cadastradas: Vetcenter, Petlar/);
  assert.match(t, /raça/);
  assert.doesNotMatch(t, /Responda \*SIM\*/);
});

test("comando editar", () => {
  assert.equal(comandoSimples("Editar"), "editar");
  assert.equal(comandoSimples("acrescentar"), "editar");
});
