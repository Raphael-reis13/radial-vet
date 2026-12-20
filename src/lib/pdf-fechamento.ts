import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { dataBR } from "./dados";
import { descricaoExame, nomeMes, observacaoLinha, type FechamentoCompleto } from "./fechamento";
import { carregarLogo } from "./marca";
import { brl } from "./precos";
import { blocosDeForma, lerFormas, type FormaCobranca } from "./forma-cobranca";

const MARINHO = rgb(2 / 255, 22 / 255, 47 / 255);
const TURQUESA = rgb(43 / 255, 184 / 255, 187 / 255);
const FUNDO = rgb(243 / 255, 246 / 255, 249 / 255);
const CINZA = rgb(0.4, 0.45, 0.5);
const TEXTO = rgb(0.06, 0.1, 0.18);
const VERDE = rgb(0.04, 0.5, 0.33);
const AMBAR = rgb(0.75, 0.42, 0.02);

const W = 595.28; // A4
const H = 841.89;
const M = 36; // margem
const LINHA = 18;
const BASE = 56; // espaço reservado ao rodapé

// A fonte padrão do PDF só entende Latin-1 (acentos do português ok). Troca o que não couber.
export const limpa = (s: string) =>
  s.replace(/[\r\n\t]+/g, " ").replace(/[^\x20-\x7E\xA0-\xFF–—•…€]/g, "?");

/** Tamanho da logo dentro do cabeçalho: altura máxima h e largura máxima de 230 pt, sem distorcer. */
export function tamanhoLogo(img: PDFImage, h: number) {
  const proporcao = img.width / img.height;
  const altura = Math.min(h, 230 / proporcao);
  return { width: altura * proporcao, height: altura };
}

export function cortar(texto: string, fonte: PDFFont, tam: number, largura: number) {
  let t = limpa(texto);
  if (fonte.widthOfTextAtSize(t, tam) <= largura) return t;
  while (t.length > 1 && fonte.widthOfTextAtSize(t + "…", tam) > largura) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

/** Gera o PDF de cobrança de uma clínica em um mês, com a marca da Radial Vet. */
export async function gerarPdfFechamento(d: FechamentoCompleto, opcoes: { formas?: FormaCobranca[] } = {}): Promise<Uint8Array> {
  const { fechamento: f, clinica, config, atendimentos, total, projecoes, pagamento } = d;
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const marca = await carregarLogo();
  const logo = marca ? (marca.tipo === "png" ? await pdf.embedPng(marca.bytes) : await pdf.embedJpg(marca.bytes)) : null;

  const titulo = `Fechamento de ${nomeMes(f.mes)}`;
  const paginas: PDFPage[] = [];

  const texto = (p: PDFPage, t: string, x: number, y: number, tam = 9, fonte = normal, cor = TEXTO) =>
    p.drawText(limpa(t), { x, y, size: tam, font: fonte, color: cor });
  const direita = (p: PDFPage, t: string, xDireita: number, y: number, tam = 9, fonte = normal, cor = TEXTO) =>
    texto(p, t, xDireita - fonte.widthOfTextAtSize(limpa(t), tam), y, tam, fonte, cor);

  // Colunas da tabela (somam a largura útil de 523 pt)
  const colunas = { num: M + 4, data: M + 28, pet: M + 80, vet: M + 190, exame: M + 262, obs: M + 326, sit: M + 392, valorDireita: W - M - 6 };
  const larguras = { pet: 106, vet: 68, exame: 60, obs: 62, sit: 66 };

  function cabecalhoPrimeiraPagina(p: PDFPage, logoImg: PDFImage | null) {
    p.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: MARINHO });
    const h = 74;
    if (logoImg) p.drawImage(logoImg, { x: M - 6, y: H - 96 + 11, ...tamanhoLogo(logoImg, h) });
    else texto(p, config.empresa_nome, M, H - 56, 18, negrito, rgb(1, 1, 1));
    direita(p, d.previa ? "PRÉVIA DE COBRANÇA" : "FECHAMENTO MENSAL", W - M, H - 44, 15, negrito, TURQUESA);
    direita(p, nomeMes(f.mes), W - M, H - 62, 11, normal, rgb(1, 1, 1));
    p.drawRectangle({ x: 0, y: H - 99, width: W, height: 3, color: TURQUESA });
  }

  function cabecalhoTabela(p: PDFPage, y: number) {
    p.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: LINHA + 2, color: MARINHO });
    const c = rgb(1, 1, 1);
    texto(p, "Nº", colunas.num, y + 2, 8, negrito, c);
    texto(p, "DATA", colunas.data, y + 2, 8, negrito, c);
    texto(p, "PET / TUTOR", colunas.pet, y + 2, 8, negrito, c);
    texto(p, "VETERINÁRIO", colunas.vet, y + 2, 8, negrito, c);
    texto(p, "EXAME", colunas.exame, y + 2, 8, negrito, c);
    texto(p, "OBSERVAÇÕES", colunas.obs, y + 2, 8, negrito, c);
    texto(p, "PAGAMENTO", colunas.sit, y + 2, 8, negrito, c);
    direita(p, "VALOR", colunas.valorDireita, y + 2, 8, negrito, c);
    return y - LINHA - 4;
  }

  function novaPagina(primeira: boolean) {
    const p = pdf.addPage([W, H]);
    paginas.push(p);
    if (primeira) {
      cabecalhoPrimeiraPagina(p, logo);
      return { p, y: H - 96 - 28 };
    }
    p.drawRectangle({ x: 0, y: H - 34, width: W, height: 34, color: MARINHO });
    texto(p, "Radial Vet", M, H - 22, 11, negrito, rgb(1, 1, 1));
    direita(p, `${clinica.nome} · ${titulo}`, W - M, H - 22, 9, normal, TURQUESA);
    return { p, y: H - 34 - 24 };
  }

  let { p, y } = novaPagina(true);

  // ---- Blocos de identificação ----
  texto(p, "CLÍNICA", M, y, 8, negrito, CINZA);
  texto(p, clinica.nome, M, y - 14, 13, negrito, MARINHO);
  let yc = y - 28;
  const dadosClinica = [
    clinica.cnpj ? `CNPJ ${clinica.cnpj}` : null,
    clinica.endereco,
    [clinica.responsavel, clinica.telefone].filter(Boolean).join(" · ") || null,
  ].filter(Boolean) as string[];
  for (const linha of dadosClinica) {
    texto(p, cortar(linha, normal, 9, 270), M, yc, 9, normal, CINZA);
    yc -= 12;
  }

  const xd = W / 2 + 40;
  texto(p, "EMITIDO POR", xd, y, 8, negrito, CINZA);
  texto(p, config.empresa_nome, xd, y - 14, 11, negrito, MARINHO);
  let ye = y - 28;
  const dadosEmpresa = [
    config.empresa_cnpj ? `CNPJ ${config.empresa_cnpj}` : null,
    [config.empresa_telefone, config.empresa_email].filter(Boolean).join(" · ") || null,
  ].filter(Boolean) as string[];
  for (const linha of dadosEmpresa) {
    texto(p, cortar(linha, normal, 9, W - M - xd), xd, ye, 9, normal, CINZA);
    ye -= 12;
  }
  y = Math.min(yc, ye) - 10;

  // ---- Resumo ----
  const resumo = [
    ["ATENDIMENTOS", String(atendimentos.length)],
    ["PROJEÇÕES", String(projecoes)],
    ["VENCIMENTO", f.data_vencimento ? dataBR(f.data_vencimento) : "—"],
    ["NOTA FISCAL", f.numero_nf ? `Nº ${f.numero_nf}` : "—"],
  ];
  const largCaixa = (W - 2 * M - 3 * 8) / 4;
  resumo.forEach(([rotulo, valor], i) => {
    const x = M + i * (largCaixa + 8);
    p.drawRectangle({ x, y: y - 34, width: largCaixa, height: 38, color: FUNDO });
    texto(p, rotulo, x + 8, y - 8, 7, negrito, CINZA);
    texto(p, cortar(valor, negrito, 12, largCaixa - 16), x + 8, y - 25, 12, negrito, MARINHO);
  });
  y -= 56;

  // ---- Tabela ----
  y = cabecalhoTabela(p, y);
  atendimentos.forEach((a, i) => {
    if (y - LINHA < BASE) {
      ({ p, y } = novaPagina(false));
      y = cabecalhoTabela(p, y);
    }
    if (i % 2 === 1) p.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: LINHA, color: FUNDO });
    const pet = a.tutor_nome ? `${a.animal_nome} / ${a.tutor_nome}` : `${a.animal_nome} / Não informado`;
    if (a.numero) texto(p, String(a.numero), colunas.num, y, 8, normal, CINZA);
    texto(p, dataBR(a.data), colunas.data, y, 9);
    texto(p, cortar(pet, normal, 9, larguras.pet), colunas.pet, y, 9);
    texto(p, cortar(a.veterinario_solicitante || "—", normal, 9, larguras.vet), colunas.vet, y, 9);
    texto(p, cortar(descricaoExame(a), normal, 9, larguras.exame), colunas.exame, y, 9);
    texto(p, cortar(observacaoLinha(a), normal, 8, larguras.obs), colunas.obs, y, 8, normal, CINZA);
    if (a.status_cobranca === "pago") {
      texto(p, cortar(a.forma_pagamento ? `Pago · ${a.forma_pagamento.replace(/^Cartão de (.)/, (_, c: string) => c.toUpperCase())}` : "Pago", negrito, 8, larguras.sit), colunas.sit, y, 8, negrito, VERDE);
    } else {
      texto(p, "Pendente", colunas.sit, y, 8, negrito, AMBAR);
    }
    direita(p, brl(a.valor), colunas.valorDireita, y, 9, negrito);
    y -= LINHA;
  });
  if (atendimentos.length === 0) {
    texto(p, "Nenhum atendimento neste fechamento.", colunas.data, y, 9, normal, CINZA);
    y -= LINHA;
  }

  // ---- Totais: total do mês, já pago e o que falta cobrar (total − pagos = pendente) ----
  if (y - 100 < BASE) ({ p, y } = novaPagina(false));
  y -= 8;
  const xc = W - M - 230;
  p.drawRectangle({ x: xc, y: y - 32, width: 230, height: 36, color: FUNDO });
  texto(p, "TOTAL DO MÊS", xc + 12, y - 8, 8, negrito, CINZA);
  direita(p, brl(total), W - M - 12, y - 8, 9, negrito, MARINHO);
  texto(p, `( - ) JÁ PAGO (${pagamento.qtdPagos} de ${atendimentos.length})`, xc + 12, y - 23, 8, negrito, CINZA);
  direita(p, brl(pagamento.pago), W - M - 12, y - 23, 9, negrito, VERDE);
  p.drawRectangle({ x: xc, y: y - 66, width: 230, height: 34, color: MARINHO });
  texto(p, pagamento.pendente > 0 ? "TOTAL (PENDENTE)" : "TUDO PAGO", xc + 12, y - 52, 9, negrito, TURQUESA);
  direita(p, brl(pagamento.pendente), W - M - 12, y - 54, 15, negrito, rgb(1, 1, 1));
  y -= 88;

  // ---- Como pagar: só quando ainda há valor pendente e alguma forma foi escolhida ----
  const blocos = pagamento.pendente > 0 ? blocosDeForma(opcoes.formas ?? lerFormas(undefined, config), config) : [];
  if (blocos.length > 0) {
    const contato = config.empresa_email || config.empresa_telefone;
    const altura = 40 + blocos.reduce((s, b) => s + 16 + b.linhas.length * 15 + 8, 0) + (contato ? 16 : 0);
    if (y - altura < BASE) ({ p, y } = novaPagina(false));
    p.drawRectangle({ x: M, y: y - altura, width: W - 2 * M, height: altura, color: FUNDO });
    p.drawRectangle({ x: M, y: y - altura, width: 4, height: altura, color: TURQUESA });
    texto(p, "COMO PAGAR", M + 18, y - 18, 11, negrito, MARINHO);
    const resumoPagar = `Valor: ${brl(pagamento.pendente)}${f.data_vencimento ? ` · Vencimento: ${dataBR(f.data_vencimento)}` : ""}`;
    direita(p, resumoPagar, W - M - 14, y - 18, 10, negrito, MARINHO);
    let yy = y - 40;
    for (const b of blocos) {
      texto(p, b.titulo.toUpperCase(), M + 18, yy, 8, negrito, TURQUESA);
      yy -= 16;
      for (const linha of b.linhas) {
        // a chave Pix é o dado que a pessoa copia: maior e em negrito
        if (b.forma === "pix") texto(p, cortar(linha, negrito, 13, W - 2 * M - 40), M + 18, yy, 13, negrito, MARINHO);
        else texto(p, cortar(linha, normal, 10, W - 2 * M - 40), M + 18, yy, 10, normal, TEXTO);
        yy -= 15;
      }
      yy -= 8;
    }
    if (contato) texto(p, cortar(`Depois de pagar, envie o comprovante para ${contato}.`, normal, 8, W - 2 * M - 40), M + 18, yy + 2, 8, normal, CINZA);
    y -= altura + 14;
  }

  const notas: string[] = [];
  if (f.data_vencimento && pagamento.pendente > 0 && blocos.length === 0) notas.push(`Pagamento até ${dataBR(f.data_vencimento)}.`);
  if (f.observacoes) notas.push(f.observacoes);
  for (const n of notas) {
    texto(p, cortar(n, normal, 9, W - 2 * M), M, y, 9, normal, CINZA);
    y -= 13;
  }

  // ---- Rodapé em todas as páginas ----
  const rodape = [config.empresa_nome, config.empresa_telefone, config.empresa_email].filter(Boolean).join("  ·  ");
  paginas.forEach((pg, i) => {
    pg.drawRectangle({ x: M, y: 40, width: W - 2 * M, height: 0.6, color: TURQUESA });
    texto(pg, rodape, M, 28, 8, normal, CINZA);
    direita(pg, `Página ${i + 1} de ${paginas.length}`, W - M, 28, 8, normal, CINZA);
    texto(pg, "Enxergando mais. Cuidando melhor.", M, 17, 7, normal, TURQUESA);
  });

  pdf.setTitle(`${config.empresa_nome} - ${clinica.nome} - ${titulo}`);
  pdf.setAuthor(config.empresa_nome);
  return pdf.save();
}
