import ExcelJS from "exceljs";
import JSZip from "jszip";
import { dataBR, STATUS_COBRANCA } from "./dados";
import { descricaoPagamento, situacaoPagamento } from "./pagamento";
import { lerFormas, textoFormas, type FormaCobranca } from "./forma-cobranca";
import { carregarLogo } from "./marca";
import { descricaoExame, nomeMes, observacaoLinha, STATUS_FECHAMENTO, type Fechamento, type FechamentoCompleto, type LinhaAtendimento } from "./fechamento";

const MARINHO = "FF02162F";
const TURQUESA = "FF2BB8BB";
const FUNDO = "FFF3F6F9";
const FORMATO_REAL = '"R$" #,##0.00';
const FORMATO_DATA = "dd/mm/yyyy";

const paraData = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};

type LogoExcel = { id: number; largura: number; altura: number };

async function novoLivro() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Radial Vet";
  wb.created = new Date();
  const marca = await carregarLogo();
  const logo: LogoExcel | null = marca
    ? {
        id: wb.addImage({
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          buffer: marca.bytes as any,
          extension: marca.tipo === "png" ? "png" : "jpeg",
        }),
        // cabe numa caixa de 190 x 75 px sem distorcer
        ...(() => {
          const p = marca.largura / marca.altura;
          const altura = Math.min(75.5, 190 / p);
          return { largura: altura * p, altura };
        })(),
      }
    : null;
  return { wb, logo };
}

/** Faixa azul-marinho com a logo, título e subtítulo no topo da planilha (linhas 1 a 4). */
function faixaMarca(ws: ExcelJS.Worksheet, logo: LogoExcel | null, colunas: number, titulo: string, subtitulo: string) {
  for (let r = 1; r <= 4; r++) {
    ws.getRow(r).height = 21;
    for (let c = 1; c <= colunas; c++) ws.getCell(r, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: MARINHO } };
  }
  if (logo) ws.addImage(logo.id, { tl: { col: 0.1, row: 0.15 }, ext: { width: logo.largura, height: logo.altura } });
  const t = ws.getCell(2, colunas);
  t.value = titulo;
  t.font = { bold: true, size: 14, color: { argb: TURQUESA } };
  t.alignment = { horizontal: "right", vertical: "middle" };
  const s = ws.getCell(3, colunas);
  s.value = subtitulo;
  s.font = { size: 11, color: { argb: "FFFFFFFF" } };
  s.alignment = { horizontal: "right", vertical: "middle" };
  ws.getRow(5).height = 8;
  ws.getCell(5, 1).border = {};
  for (let c = 1; c <= colunas; c++) ws.getCell(5, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: TURQUESA } };
}

function cabecalhoTabela(ws: ExcelJS.Worksheet, linha: number, titulos: string[]) {
  const row = ws.getRow(linha);
  titulos.forEach((t, i) => {
    const c = row.getCell(i + 1);
    c.value = t;
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MARINHO } };
    c.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  });
  row.height = 22;
}

function zebra(ws: ExcelJS.Worksheet, linha: number, colunas: number) {
  for (let c = 1; c <= colunas; c++) ws.getCell(linha, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: FUNDO } };
}

function linhaTotal(ws: ExcelJS.Worksheet, linha: number, colunas: number) {
  for (let c = 1; c <= colunas; c++) {
    const cel = ws.getCell(linha, c);
    cel.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
    cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MARINHO } };
  }
  ws.getRow(linha).height = 22;
}

/**
 * Gera o arquivo e ajusta o XML do desenho da logo para abrir sem aviso em Excel antigos (2007/2010):
 * remove a extensão "creationId" (Office 2010+) e troca o tamanho zerado da forma pelo tamanho real da imagem.
 */
async function paraBuffer(wb: ExcelJS.Workbook) {
  const bruto = await wb.xlsx.writeBuffer();
  const zip = await JSZip.loadAsync(bruto);
  for (const nome of Object.keys(zip.files).filter((n) => /^xl\/drawings\/drawing\d+\.xml$/.test(n))) {
    let xml = await zip.file(nome)!.async("string");
    xml = xml.replace(/<a:extLst>[\s\S]*?<\/a:extLst>/g, "");
    xml = xml.replace(/<xdr:ext cx="(\d+)" cy="(\d+)"\/>([\s\S]*?)<a:ext cx="0" cy="0"\/>/g, '<xdr:ext cx="$1" cy="$2"/>$3<a:ext cx="$1" cy="$2"/>');
    zip.file(nome, xml);
  }
  return new Uint8Array(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
}

/** Excel de cobrança de uma clínica em um mês (mesmos dados do PDF, com a marca). */
export async function gerarExcelFechamento(d: FechamentoCompleto, opcoes: { formas?: FormaCobranca[] } = {}): Promise<Uint8Array> {
  const { fechamento: f, clinica, config, atendimentos, total, pagamento } = d;
  const { wb, logo } = await novoLivro();
  const COLS = 13;
  const ws = wb.addWorksheet("Fechamento", {
    views: [{ state: "frozen", ySplit: 13, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.columns = [7, 12, 8, 20, 22, 20, 10, 10, 24, 18, 30, 32, 15].map((width) => ({ width }));
  faixaMarca(ws, logo, COLS, d.previa ? "PRÉVIA DE COBRANÇA" : "FECHAMENTO MENSAL", nomeMes(f.mes));

  const info: [string, string][] = [
    ["Clínica", clinica.nome],
    ["CNPJ", clinica.cnpj ?? "—"],
    ["Vencimento", f.data_vencimento ? dataBR(f.data_vencimento) : "—"],
    ["Nota fiscal", f.numero_nf ? "Nº " + f.numero_nf : "—"],
    ["Emitido por", [config.empresa_nome, config.empresa_cnpj && "CNPJ " + config.empresa_cnpj].filter(Boolean).join(" · ")],
    ["Dados para pagamento", textoFormas(opcoes.formas ?? lerFormas(undefined, config), config).join("  |  ") || "—"],
  ];
  info.forEach(([rotulo, valor], i) => {
    const r = 7 + i;
    ws.getCell(r, 1).value = rotulo;
    ws.getCell(r, 1).font = { bold: true, color: { argb: "FF64748B" }, size: 10 };
    ws.getCell(r, 3).value = valor;
    ws.getCell(r, 3).font = { bold: i === 0, size: i === 0 ? 12 : 10 };
  });

  cabecalhoTabela(ws, 13, ["Nº", "Data", "Hora", "Pet", "Tutor", "Espécie / raça", "Idade", "Peso (kg)", "Veterinário", "Exame", "Observações", "Pagamento", "Valor"]);
  atendimentos.forEach((a, i) => {
    const r = 14 + i;
    const row = ws.getRow(r);
    row.getCell(1).value = a.numero ?? "";
    row.getCell(2).value = paraData(a.data);
    row.getCell(2).numFmt = FORMATO_DATA;
    row.getCell(2).alignment = { horizontal: "left" };
    row.getCell(3).value = a.hora?.slice(0, 5) ?? "";
    row.getCell(4).value = a.animal_nome;
    row.getCell(5).value = a.tutor_nome || "Não informado";
    row.getCell(6).value = [a.especie, a.raca].filter(Boolean).join(" · ");
    row.getCell(7).value = a.idade ?? "";
    row.getCell(8).value = a.peso_kg === null || a.peso_kg === undefined ? "" : Number(a.peso_kg);
    row.getCell(8).numFmt = "0.000";
    row.getCell(9).value = a.veterinario_solicitante ?? "";
    row.getCell(10).value = descricaoExame(a);
    row.getCell(11).value = observacaoLinha(a);
    row.getCell(12).value = a.status_cobranca === "pago" ? ["Pago", descricaoPagamento(a)].filter(Boolean).join(" · ") : situacaoPagamento(a);
    row.getCell(13).value = Number(a.valor);
    row.getCell(13).numFmt = FORMATO_REAL;
    if (i % 2 === 1) zebra(ws, r, COLS);
  });

  const ultima = 13 + atendimentos.length;
  const rt = ultima + 2;
  ws.getCell(rt, 12).value = "TOTAL DO MÊS";
  ws.getCell(rt, 12).alignment = { horizontal: "right" };
  ws.getCell(rt, 13).value = { formula: atendimentos.length ? "SUM(M14:M" + ultima + ")" : "0", result: total };
  ws.getCell(rt, 13).numFmt = FORMATO_REAL;
  linhaTotal(ws, rt, COLS);
  // total − já pago = pendente (a cobrar)
  ws.getCell(rt + 1, 12).value = "( - ) JÁ PAGO";
  ws.getCell(rt + 1, 12).alignment = { horizontal: "right" };
  ws.getCell(rt + 1, 13).value = { formula: atendimentos.length ? 'SUMIF(L14:L' + ultima + ',"Pago*",M14:M' + ultima + ")" : "0", result: pagamento.pago };
  ws.getCell(rt + 1, 13).numFmt = FORMATO_REAL;
  ws.getCell(rt + 1, 13).font = { bold: true, color: { argb: "FF0B7F54" } };
  ws.getCell(rt + 2, 12).value = "TOTAL (PENDENTE)";
  ws.getCell(rt + 2, 12).alignment = { horizontal: "right" };
  ws.getCell(rt + 2, 13).value = { formula: `M${rt}-M${rt + 1}`, result: pagamento.pendente };
  ws.getCell(rt + 2, 13).numFmt = FORMATO_REAL;
  linhaTotal(ws, rt + 2, COLS);
  if (atendimentos.length) ws.autoFilter = { from: { row: 13, column: 1 }, to: { row: ultima, column: COLS } };

  return paraBuffer(wb);
}

type DadosMes = {
  /** Texto do período mostrado no topo (ex.: "Dezembro de 2026" ou "01/12/2026 a 15/12/2026"). */
  periodo: string;
  atendimentos: LinhaAtendimento[];
  fechamentos: (Fechamento & { clinicaNome: string })[];
};

/** Excel geral do mês: todos os atendimentos + resumos por clínica e por laudista. */
export async function gerarExcelMes({ periodo, atendimentos, fechamentos }: DadosMes): Promise<Uint8Array> {
  const { wb, logo } = await novoLivro();
  const sub = periodo;

  // ----- Aba 1: atendimentos -----
  const colunasAt = 22;
  const ws = wb.addWorksheet("Atendimentos", { views: [{ state: "frozen", ySplit: 7, showGridLines: false }] });
  ws.columns = [12, 8, 22, 20, 20, 12, 12, 11, 9, 8, 14, 16, 12, 11, 13, 16, 24, 20, 10, 10, 8, 30].map((width) => ({ width }));
  faixaMarca(ws, logo, colunasAt, "ATENDIMENTOS DO MÊS", sub);
  cabecalhoTabela(ws, 7, ["Data", "Hora", "Clínica", "Pet", "Tutor", "Espécie", "Exame", "Projeções", "Plantão", "Plano", "Valor", "Laudista", "Repasse", "Laudo", "Cobrança", "Raça", "Veterinário", "Região", "Idade", "Peso (kg)", "Nº", "Forma de pagamento"]);
  atendimentos.forEach((a, i) => {
    const r = 8 + i;
    const row = ws.getRow(r);
    const vals: (string | number | Date)[] = [
      paraData(a.data), a.hora?.slice(0, 5) ?? "", a.clinicas?.nome ?? "", a.animal_nome, a.tutor_nome ?? "", a.especie ?? "",
      a.tipo_exame === "ecg" ? "ECG" : "Raio-X", a.projecoes, a.plantao ? "Sim" : "", a.plano ? "Sim" : "",
      Number(a.valor), a.laudistas?.nome ?? "", Number(a.valor_laudo), a.laudo_status === "enviado" ? "Enviado" : "Pendente",
      STATUS_COBRANCA[a.status_cobranca], a.raca ?? "", a.veterinario_solicitante ?? "", a.regiao ?? "", a.idade ?? "", a.peso_kg === null || a.peso_kg === undefined ? "" : Number(a.peso_kg),
      a.numero ?? "", descricaoPagamento(a),
    ];
    vals.forEach((v, c) => (row.getCell(c + 1).value = v));
    row.getCell(1).numFmt = FORMATO_DATA;
    row.getCell(1).alignment = { horizontal: "left" };
    row.getCell(11).numFmt = FORMATO_REAL;
    row.getCell(13).numFmt = FORMATO_REAL;
    if (i % 2 === 1) zebra(ws, r, colunasAt);
  });
  const ult = 7 + atendimentos.length;
  const rt = ult + 2;
  const totalValor = atendimentos.reduce((s, a) => s + Number(a.valor), 0);
  const totalRepasse = atendimentos.reduce((s, a) => s + Number(a.valor_laudo), 0);
  ws.getCell(rt, 7).value = "TOTAL";
  ws.getCell(rt, 7).alignment = { horizontal: "right" };
  ws.getCell(rt, 8).value = { formula: atendimentos.length ? `SUM(H8:H${ult})` : "0", result: atendimentos.reduce((s, a) => s + a.projecoes, 0) };
  ws.getCell(rt, 11).value = { formula: atendimentos.length ? `SUM(K8:K${ult})` : "0", result: totalValor };
  ws.getCell(rt, 13).value = { formula: atendimentos.length ? `SUM(M8:M${ult})` : "0", result: totalRepasse };
  ws.getCell(rt, 11).numFmt = FORMATO_REAL;
  ws.getCell(rt, 13).numFmt = FORMATO_REAL;
  linhaTotal(ws, rt, colunasAt);
  if (atendimentos.length) ws.autoFilter = { from: { row: 7, column: 1 }, to: { row: ult, column: colunasAt } };

  // ----- Aba 2: por clínica -----
  const porClinica = new Map<string, { qtd: number; proj: number; valor: number }>();
  for (const a of atendimentos) {
    const k = a.clinicas?.nome ?? "—";
    const g = porClinica.get(k) ?? { qtd: 0, proj: 0, valor: 0 };
    g.qtd++; g.proj += a.projecoes; g.valor += Number(a.valor);
    porClinica.set(k, g);
  }
  const wc = wb.addWorksheet("Por clínica", { views: [{ state: "frozen", ySplit: 7, showGridLines: false }] });
  wc.columns = [30, 12, 12, 16, 22, 14].map((width) => ({ width }));
  faixaMarca(wc, logo, 6, "RESUMO POR CLÍNICA", sub);
  cabecalhoTabela(wc, 7, ["Clínica", "Atendimentos", "Projeções", "Total", "Situação do fechamento", "NF"]);
  const linhasC = [...porClinica.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  linhasC.forEach(([nome, g], i) => {
    const r = 8 + i;
    const fech = fechamentos.find((x) => x.clinicaNome === nome);
    const row = wc.getRow(r);
    [nome, g.qtd, g.proj, g.valor, fech ? STATUS_FECHAMENTO[fech.status] : "Sem fechamento", fech?.numero_nf ?? ""].forEach((v, c) => (row.getCell(c + 1).value = v));
    row.getCell(4).numFmt = FORMATO_REAL;
    if (i % 2 === 1) zebra(wc, r, 6);
  });
  const rtc = 8 + linhasC.length + 1;
  wc.getCell(rtc, 1).value = "TOTAL";
  const ultC = 7 + linhasC.length;
  wc.getCell(rtc, 2).value = { formula: linhasC.length ? `SUM(B8:B${ultC})` : "0", result: atendimentos.length };
  wc.getCell(rtc, 4).value = { formula: linhasC.length ? `SUM(D8:D${ultC})` : "0", result: totalValor };
  wc.getCell(rtc, 4).numFmt = FORMATO_REAL;
  linhaTotal(wc, rtc, 6);

  // ----- Aba 3: por laudista -----
  const porLaudista = new Map<string, { qtd: number; repasse: number; pend: number }>();
  for (const a of atendimentos) {
    const k = a.laudistas?.nome ?? "Sem laudista";
    const g = porLaudista.get(k) ?? { qtd: 0, repasse: 0, pend: 0 };
    g.qtd++; g.repasse += Number(a.valor_laudo); if (a.laudo_status === "pendente") g.pend++;
    porLaudista.set(k, g);
  }
  const wl = wb.addWorksheet("Por laudista", { views: [{ state: "frozen", ySplit: 7, showGridLines: false }] });
  wl.columns = [26, 12, 14, 16].map((width) => ({ width }));
  faixaMarca(wl, logo, 4, "REPASSE AOS LAUDISTAS", sub);
  cabecalhoTabela(wl, 7, ["Laudista", "Laudos", "Pendentes", "A repassar"]);
  const linhasL = [...porLaudista.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  linhasL.forEach(([nome, g], i) => {
    const r = 8 + i;
    const row = wl.getRow(r);
    [nome, g.qtd, g.pend, g.repasse].forEach((v, c) => (row.getCell(c + 1).value = v));
    row.getCell(4).numFmt = FORMATO_REAL;
    if (i % 2 === 1) zebra(wl, r, 4);
  });
  const rtl = 8 + linhasL.length + 1;
  const ultL = 7 + linhasL.length;
  wl.getCell(rtl, 1).value = "TOTAL";
  wl.getCell(rtl, 4).value = { formula: linhasL.length ? `SUM(D8:D${ultL})` : "0", result: totalRepasse };
  wl.getCell(rtl, 4).numFmt = FORMATO_REAL;
  linhaTotal(wl, rtl, 4);

  return paraBuffer(wb);
}

/** Excel de repasse (quanto pagar a cada laudista no período): aba de resumo e aba com todos os laudos. */
export async function gerarExcelRepasse(d: import("./repasse").DadosRepasse): Promise<Uint8Array> {
  const { wb, logo } = await novoLivro();
  const sub = d.rotulo;

  // ----- Aba 1: resumo por laudista -----
  const wr = wb.addWorksheet("Resumo", { views: [{ state: "frozen", ySplit: 7, showGridLines: false }] });
  wr.columns = [28, 34, 10, 11, 16].map((width) => ({ width }));
  faixaMarca(wr, logo, 5, "REPASSE AOS LAUDISTAS", sub);
  cabecalhoTabela(wr, 7, ["Laudista", "Empresa / CPF-CNPJ", "Laudos", "Pendentes", "A pagar"]);
  d.grupos.forEach((g, i) => {
    const r = 8 + i;
    const l = g.laudista;
    const row = wr.getRow(r);
    [l.nome, l.autonomo ? `Autônomo${l.documento ? " · " + l.documento : ""}` : l.empresa ?? "", g.atendimentos.length, g.pendentes, g.total].forEach((v, c) => (row.getCell(c + 1).value = v));
    row.getCell(5).numFmt = FORMATO_REAL;
    if (i % 2 === 1) zebra(wr, r, 5);
  });
  const total = d.grupos.reduce((s, g) => s + g.total, 0);
  const rt = 8 + d.grupos.length + 1;
  wr.getCell(rt, 1).value = "TOTAL A PAGAR";
  wr.getCell(rt, 5).value = { formula: d.grupos.length ? `SUM(E8:E${7 + d.grupos.length})` : "0", result: total };
  wr.getCell(rt, 5).numFmt = FORMATO_REAL;
  linhaTotal(wr, rt, 5);

  // ----- Aba 2: todos os laudos -----
  const COLS = 8;
  const wa = wb.addWorksheet("Laudos", { views: [{ state: "frozen", ySplit: 7, showGridLines: false }] });
  wa.columns = [24, 12, 22, 22, 24, 18, 11, 15].map((width) => ({ width }));
  faixaMarca(wa, logo, COLS, "LAUDOS DO PERÍODO", sub);
  cabecalhoTabela(wa, 7, ["Laudista", "Data", "Pet", "Tutor", "Clínica", "Exame", "Laudo", "Repasse"]);
  const todos = d.grupos.flatMap((g) => g.atendimentos.map((a) => ({ nome: g.laudista.nome, a })));
  todos.forEach(({ nome, a }, i) => {
    const r = 8 + i;
    const row = wa.getRow(r);
    row.getCell(1).value = nome;
    row.getCell(2).value = paraData(a.data);
    row.getCell(2).numFmt = FORMATO_DATA;
    row.getCell(2).alignment = { horizontal: "left" };
    row.getCell(3).value = a.animal_nome;
    row.getCell(4).value = a.tutor_nome || "Não informado";
    row.getCell(5).value = a.clinicas?.nome ?? "";
    row.getCell(6).value = descricaoExame(a);
    row.getCell(7).value = a.laudo_status === "enviado" ? "Enviado" : "Pendente";
    row.getCell(8).value = Number(a.valor_laudo);
    row.getCell(8).numFmt = FORMATO_REAL;
    if (i % 2 === 1) zebra(wa, r, COLS);
  });
  const ult = 7 + todos.length;
  const rtl = ult + 2;
  wa.getCell(rtl, 7).value = "TOTAL";
  wa.getCell(rtl, 8).value = { formula: todos.length ? `SUM(H8:H${ult})` : "0", result: total };
  wa.getCell(rtl, 8).numFmt = FORMATO_REAL;
  linhaTotal(wa, rtl, COLS);
  if (todos.length) wa.autoFilter = { from: { row: 7, column: 1 }, to: { row: ult, column: COLS } };

  return paraBuffer(wb);
}
