import test from "node:test";
import assert from "node:assert/strict";
import { candidatosGemini, selecionarModelosGemini } from "./gemini-modelos.ts";

const g = ["generateContent"];

test("seleciona só modelos gemini de texto e põe Flash mais novo e estável primeiro", () => {
  const r = selecionarModelosGemini([
    { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
    { name: "models/gemini-2.0-flash", supportedGenerationMethods: g },
    { name: "models/gemini-2.5-flash-preview-tts", supportedGenerationMethods: g },
    { name: "models/gemini-3-flash", supportedGenerationMethods: g },
    { name: "models/gemini-2.5-pro", supportedGenerationMethods: g },
    { name: "models/gemini-3-flash", supportedGenerationMethods: g },
  ]);
  assert.deepEqual(r, ["gemini-3-flash", "gemini-2.0-flash", "gemini-2.5-pro"]);
});

test("candidatos: preferido primeiro, sem repetir, com o apelido padrão no fim", () => {
  assert.deepEqual(candidatosGemini("", ["a", "b"]), ["a", "b", "gemini-flash-latest"]);
  assert.deepEqual(candidatosGemini("b", ["a", "b"]), ["b", "a", "gemini-flash-latest"]);
  assert.deepEqual(candidatosGemini("", []), ["gemini-flash-latest"]);
});
