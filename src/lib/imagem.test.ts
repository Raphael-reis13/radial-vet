import test from "node:test";
import assert from "node:assert/strict";
import { dimensoesImagem } from "./imagem.ts";

test("lê as dimensões de um PNG", () => {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(300, 16);
  b.writeUInt32BE(120, 20);
  assert.deepEqual(dimensoesImagem(b), { tipo: "png", largura: 300, altura: 120 });
});

test("lê as dimensões de um JPEG", () => {
  // SOI, APP0 (16 bytes), SOF0 com 80 de altura e 200 de largura
  const b = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x50, 0x00, 0xc8, 0x03,
  ]);
  assert.deepEqual(dimensoesImagem(b), { tipo: "jpg", largura: 200, altura: 80 });
});

test("recusa o que não é PNG nem JPEG", () => {
  assert.equal(dimensoesImagem(Buffer.from("<svg></svg>")), null);
  assert.equal(dimensoesImagem(Buffer.alloc(0)), null);
});
