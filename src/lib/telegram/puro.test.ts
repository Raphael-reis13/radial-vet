import { test } from "node:test";
import assert from "node:assert/strict";
import { extrairCodigo, gerarCodigo, limparComando, mimeDoCaminho, segredoValido, TAMANHO_CODIGO } from "./puro.ts";
import { lerJsonExtracao } from "../whatsapp/esquema.ts";
import { comandoSimples } from "../whatsapp/texto.ts";

test("código de vínculo: gera, reconhece no /start e rejeita o que não é código", () => {
  const c = gerarCodigo();
  assert.equal(c.length, TAMANHO_CODIGO);
  assert.equal(extrairCodigo(c), c);
  assert.equal(extrairCodigo(`/start ${c}`), c);
  assert.equal(extrairCodigo(`/start@MeuBot ${c.toLowerCase()}`), c);
  assert.equal(extrairCodigo("abcd 2345"), "ABCD2345");
  assert.equal(extrairCodigo("Thor"), null);
  assert.equal(extrairCodigo("ABCD0OIL"), null); // 0, O, I, L não existem no alfabeto
  assert.equal(extrairCodigo("/start"), null);
});

test("segredo do webhook", () => {
  assert.ok(segredoValido("abc", "abc"));
  assert.ok(!segredoValido("abd", "abc"));
  assert.ok(!segredoValido("abcd", "abc"));
  assert.ok(!segredoValido(null, "abc"));
  assert.ok(!segredoValido("abc", undefined));
  assert.ok(!segredoValido("", ""));
});

test("comandos do Telegram viram os comandos de sempre", () => {
  assert.equal(comandoSimples(limparComando("/resumo@MeuBot")), "resumo_dia");
  assert.equal(comandoSimples("/mes"), "resumo_mes");
  assert.equal(comandoSimples("/ajuda"), "ajuda");
  assert.equal(comandoSimples("/start"), "ajuda");
  assert.equal(comandoSimples("/desfazer"), "desfazer");
  assert.equal(comandoSimples("/cancelar"), "nao");
});

test("mime do áudio pelo caminho", () => {
  assert.equal(mimeDoCaminho("voice/file_1.oga"), "audio/ogg");
  assert.equal(mimeDoCaminho("music/file_2.mp3"), "audio/mpeg");
  assert.equal(mimeDoCaminho("x/file", "audio/x-foo"), "audio/x-foo");
});

test("JSON da IA: aceita cerca de código e chaves faltando", () => {
  const r = lerJsonExtracao('```json\n{"fala_de_atendimento": true, "clinica": "Vetcenter", "animal": "Thor", "projecoes": 3}\n```');
  assert.ok(r);
  assert.equal(r.fala_de_atendimento, true);
  assert.equal(r.clinica, "Vetcenter");
  assert.equal(r.projecoes, 3);
  assert.equal(r.laudista, null);
  assert.equal(r.novo_atendimento, false);
  assert.equal(lerJsonExtracao("não é json"), null);
  assert.equal(lerJsonExtracao('{"projecoes": "três"}'), null);
});
