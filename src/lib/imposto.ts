/**
 * Estimativa do Simples Nacional (Anexos III e V), vigente a partir de 2018 (LC 155/2016).
 * Se a lei mudar, atualize as tabelas abaixo e a data em VIGENCIA.
 */
export const VIGENCIA = "tabelas do Simples Nacional vigentes desde 01/01/2018";

export type Anexo = "3" | "5";
type Faixa = { ate: number; nominal: number; deduzir: number };

export const FAIXAS: Record<Anexo, Faixa[]> = {
  "3": [
    { ate: 180_000, nominal: 6, deduzir: 0 },
    { ate: 360_000, nominal: 11.2, deduzir: 9_360 },
    { ate: 720_000, nominal: 13.5, deduzir: 17_640 },
    { ate: 1_800_000, nominal: 16, deduzir: 35_640 },
    { ate: 3_600_000, nominal: 21, deduzir: 125_640 },
    { ate: 4_800_000, nominal: 33, deduzir: 648_000 },
  ],
  "5": [
    { ate: 180_000, nominal: 15.5, deduzir: 0 },
    { ate: 360_000, nominal: 18, deduzir: 4_500 },
    { ate: 720_000, nominal: 19.5, deduzir: 9_900 },
    { ate: 1_800_000, nominal: 20.5, deduzir: 17_100 },
    { ate: 3_600_000, nominal: 23, deduzir: 62_100 },
    { ate: 4_800_000, nominal: 30.5, deduzir: 540_000 },
  ],
};

/** Alíquota efetiva (%) para o faturamento dos últimos 12 meses (RBT12). */
export function aliquotaEfetiva(anexo: Anexo, rbt12: number) {
  const faixas = FAIXAS[anexo];
  const f = faixas.find((x) => rbt12 <= x.ate) ?? faixas[faixas.length - 1];
  if (rbt12 <= 0 || rbt12 <= faixas[0].ate) return faixas[0].nominal;
  return ((rbt12 * (f.nominal / 100) - f.deduzir) / rbt12) * 100;
}

const meses = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/**
 * Faturamento dos 12 meses anteriores a `mes`.
 * Meses anteriores ao início do sistema usam `mediaAnterior` (informada em Ajustes).
 * Sem essa média e com menos de 12 meses de histórico, projeta a média dos meses existentes × 12
 * (e, no primeiro mês, o próprio mês × 12), como o Simples faz para empresa nova.
 */
export function calcularRbt12(mes: string, serie: Record<string, number>, primeiroMes: string | null, mediaAnterior: number, faturadoMes: number) {
  const anteriores = Array.from({ length: 12 }, (_, i) => meses(mes, -(i + 1)));
  const comDados = primeiroMes ? anteriores.filter((m) => m >= primeiroMes) : [];
  if (mediaAnterior > 0) {
    return anteriores.reduce((s, m) => s + (primeiroMes && m >= primeiroMes ? serie[m] ?? 0 : mediaAnterior), 0);
  }
  if (comDados.length >= 12) return comDados.reduce((s, m) => s + (serie[m] ?? 0), 0);
  if (comDados.length === 0) return faturadoMes * 12;
  return (comDados.reduce((s, m) => s + (serie[m] ?? 0), 0) / comDados.length) * 12;
}

export type EntradaImposto = {
  modo: "simples" | "fixo";
  anexo: Anexo;
  aliquotaFixa: number;
  proLabore: number;
  mediaAnterior: number;
  /** Faturamento de cada mês do sistema (série completa dos últimos 13 meses até o fim do período). */
  serie: Record<string, number>;
  primeiroMes: string | null;
  /** Faturamento do período pedido, por mês (AAAA-MM). */
  faturadoPorMes: Record<string, number>;
};

export type ResultadoImposto = {
  das: number;
  inss: number;
  total: number;
  /** Alíquota efetiva média do período (%), sobre o faturado. */
  aliquota: number;
  rbt12: number;
  fatorR: number | null;
  /** Pró-labore mínimo para ficar no Anexo III (28% do RBT12 ÷ 12). */
  proLaboreMinimo: number;
  alertaFatorR: boolean;
};

export function estimarImposto(e: EntradaImposto): ResultadoImposto {
  const mesesPeriodo = Object.keys(e.faturadoPorMes);
  const faturado = mesesPeriodo.reduce((s, m) => s + e.faturadoPorMes[m], 0);
  if (e.modo === "fixo") {
    const das = (faturado * e.aliquotaFixa) / 100;
    return { das, inss: 0, total: das, aliquota: e.aliquotaFixa, rbt12: 0, fatorR: null, proLaboreMinimo: 0, alertaFatorR: false };
  }
  let das = 0;
  let ultimoRbt = 0;
  for (const m of mesesPeriodo) {
    const rbt = calcularRbt12(m, e.serie, e.primeiroMes, e.mediaAnterior, e.faturadoPorMes[m]);
    ultimoRbt = rbt;
    das += (e.faturadoPorMes[m] * aliquotaEfetiva(e.anexo, rbt)) / 100;
  }
  const inss = e.proLabore * 0.11 * mesesPeriodo.length;
  const base = ultimoRbt > 0 ? ultimoRbt : faturado * 12;
  const fatorR = base > 0 ? (e.proLabore * 12) / base : null;
  const proLaboreMinimo = (base * 0.28) / 12;
  return {
    das, inss, total: das + inss, aliquota: faturado > 0 ? (das / faturado) * 100 : 0,
    rbt12: ultimoRbt, fatorR, proLaboreMinimo,
    alertaFatorR: e.anexo === "3" && fatorR !== null && fatorR < 0.28,
  };
}
