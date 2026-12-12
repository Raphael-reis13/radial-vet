import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { dataBR } from "./dados";
import { descricaoExame } from "./fechamento";
import { carregarLogo } from "./marca";
import { cortar, limpa, tamanhoLogo } from "./pdf-fechamento";
import { brl } from "./precos";
import type { DadosRepasse, GrupoRepasse } from "./repasse";

const MARINHO = rgb(2 / 255, 22 / 255, 47 / 255);
const TURQUESA = rgb(43 / 255, 184 / 255, 187 / 255);
const FUNDO = rgb(243 / 255, 246 / 255, 249 / 255);
const CINZA = rgb(0.4, 0.45, 0.5);
const TEXTO = rgb(0.06, 0.1, 0.18);
const W = 595.28, H = 841.89, M = 36, LINHA = 18, BASE = 56;

/** PDF de conferência do repasse a um laudista no período: quanto a Radial Vet tem a PAGAR a ele. */
export async function gerarPdfRepasse(d: DadosRepasse, g: GrupoRepasse): Promise<Uint8Array> {
  const { config, rotulo } = d;
  const l = g.laudista;
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const marca = await carregarLogo();
  const logo = marca ? (marca.tipo === "png" ? await pdf.embedPng(marca.bytes) : await pdf.embedJpg(marca.bytes)) : null;
  const paginas: PDFPage[] = [];

  const texto = (p: PDFPage, t: string, x: number, y: number, tam = 9, fonte = normal, cor = TEXTO) =>
    p.drawText(limpa(t), { x, y, size: tam, font: fonte, color: cor });
  const direita = (p: PDFPage, t: string, xD: number, y: number, tam = 9, fonte = normal, cor = TEXTO) =>
    texto(p, t, xD - fonte.widthOfTextAtSize(limpa(t), tam), y, tam, fonte, cor);

  const col = { data: M + 6, pet: M + 58, clinica: M + 214, exame: M + 332, laudo: M + 416, valor: W - M - 6 };
  const larg = { pet: 148, clinica: 110, exame: 78, laudo: 56 };

  function novaPagina(primeira: boolean) {
    const p = pdf.addPage([W, H]);
    paginas.push(p);
    if (primeira) {
      p.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: MARINHO });
      const h = 74;
      if (logo) p.drawImage(logo, { x: M - 6, y: H - 96 + 11, ...tamanhoLogo(logo, h) });
      else texto(p, config.empresa_nome, M, H - 56, 18, negrito, rgb(1, 1, 1));
      direita(p, "REPASSE AO LAUDISTA", W - M, H - 44, 15, negrito, TURQUESA);
      direita(p, rotulo, W - M, H - 62, 11, normal, rgb(1, 1, 1));
      p.drawRectangle({ x: 0, y: H - 99, width: W, height: 3, color: TURQUESA });
      return { p, y: H - 96 - 28 };
    }
    p.drawRectangle({ x: 0, y: H - 34, width: W, height: 34, color: MARINHO });
    texto(p, "Radial Vet", M, H - 22, 11, negrito, rgb(1, 1, 1));
    direita(p, `${l.nome} · ${rotulo}`, W - M, H - 22, 9, normal, TURQUESA);
    return { p, y: H - 34 - 24 };
  }
  function cabecalhoTabela(p: PDFPage, y: number) {
    p.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: LINHA + 2, color: MARINHO });
    const c = rgb(1, 1, 1);
    texto(p, "DATA", col.data, y + 2, 8, negrito, c);
    texto(p, "PET / TUTOR", col.pet, y + 2, 8, negrito, c);
    texto(p, "CLÍNICA", col.clinica, y + 2, 8, negrito, c);
    texto(p, "EXAME", col.exame, y + 2, 8, negrito, c);
    texto(p, "LAUDO", col.laudo, y + 2, 8, negrito, c);
    direita(p, "REPASSE", col.valor, y + 2, 8, negrito, c);
    return y - LINHA - 4;
  }

  let { p, y } = novaPagina(true);

  texto(p, "LAUDISTA", M, y, 8, negrito, CINZA);
  texto(p, l.nome, M, y - 14, 13, negrito, MARINHO);
  let yc = y - 28;
  const dadosL = [
    l.autonomo ? `Autônomo${l.documento ? ` · CPF/CNPJ ${l.documento}` : ""}` : l.empresa ? `Empresa: ${l.empresa}` : null,
    [l.telefone, l.email].filter(Boolean).join(" · ") || null,
  ].filter(Boolean) as string[];
  for (const linha of dadosL) { texto(p, cortar(linha, normal, 9, 270), M, yc, 9, normal, CINZA); yc -= 12; }

  const xd = W / 2 + 40;
  texto(p, "PAGADOR", xd, y, 8, negrito, CINZA);
  texto(p, config.empresa_nome, xd, y - 14, 11, negrito, MARINHO);
  let ye = y - 28;
  const dadosE = [config.empresa_cnpj ? `CNPJ ${config.empresa_cnpj}` : null, [config.empresa_telefone, config.empresa_email].filter(Boolean).join(" · ") || null].filter(Boolean) as string[];
  for (const linha of dadosE) { texto(p, cortar(linha, normal, 9, W - M - xd), xd, ye, 9, normal, CINZA); ye -= 12; }
  y = Math.min(yc, ye) - 10;

  const caixas: [string, string][] = [
    ["PERÍODO", rotulo],
    ["LAUDOS", String(g.atendimentos.length)],
    ["PENDENTES", String(g.pendentes)],
    ["A PAGAR", brl(g.total)],
  ];
  const lc = (W - 2 * M - 3 * 8) / 4;
  caixas.forEach(([r, v], i) => {
    const x = M + i * (lc + 8);
    p.drawRectangle({ x, y: y - 34, width: lc, height: 38, color: FUNDO });
    texto(p, r, x + 8, y - 8, 7, negrito, CINZA);
    texto(p, cortar(v, negrito, 12, lc - 16), x + 8, y - 25, 12, negrito, MARINHO);
  });
  y -= 56;

  y = cabecalhoTabela(p, y);
  g.atendimentos.forEach((a, i) => {
    if (y - LINHA < BASE) { ({ p, y } = novaPagina(false)); y = cabecalhoTabela(p, y); }
    if (i % 2 === 1) p.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: LINHA, color: FUNDO });
    const pet = `${a.animal_nome} / ${a.tutor_nome || "Não informado"}`;
    texto(p, dataBR(a.data), col.data, y, 9);
    texto(p, cortar(pet, normal, 9, larg.pet), col.pet, y, 9);
    texto(p, cortar(a.clinicas?.nome ?? "—", normal, 9, larg.clinica), col.clinica, y, 9);
    texto(p, cortar(descricaoExame(a), normal, 9, larg.exame), col.exame, y, 9);
    texto(p, a.laudo_status === "enviado" ? "Enviado" : "Pendente", col.laudo, y, 8, normal, a.laudo_status === "enviado" ? CINZA : rgb(0.7, 0.4, 0));
    direita(p, brl(a.valor_laudo), col.valor, y, 9, negrito);
    y -= LINHA;
  });

  if (y - 70 < BASE) ({ p, y } = novaPagina(false));
  y -= 8;
  p.drawRectangle({ x: W - M - 230, y: y - 30, width: 230, height: 34, color: MARINHO });
  texto(p, "TOTAL A PAGAR", W - M - 218, y - 16, 9, negrito, TURQUESA);
  direita(p, brl(g.total), W - M - 12, y - 18, 15, negrito, rgb(1, 1, 1));
  y -= 52;
  texto(p, "Documento para conferência. O valor de cada laudo é o gravado no atendimento.", M, y, 9, normal, CINZA);

  const rodape = [config.empresa_nome, config.empresa_telefone, config.empresa_email].filter(Boolean).join("  ·  ");
  paginas.forEach((pg, i) => {
    pg.drawRectangle({ x: M, y: 40, width: W - 2 * M, height: 0.6, color: TURQUESA });
    texto(pg, rodape, M, 28, 8, normal, CINZA);
    direita(pg, `Página ${i + 1} de ${paginas.length}`, W - M, 28, 8, normal, CINZA);
    texto(pg, "Enxergando mais. Cuidando melhor.", M, 17, 7, normal, TURQUESA);
  });
  pdf.setTitle(`${config.empresa_nome} - Repasse ${l.nome} - ${rotulo}`);
  pdf.setAuthor(config.empresa_nome);
  return pdf.save();
}
