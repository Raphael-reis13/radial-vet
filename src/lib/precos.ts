// Regras de preço da Radial Vet.
// Função pura (sem banco), usada no formulário e no servidor, e testada em precos.test.ts.

export type TabelaPreco = {
  preco_1: number;
  preco_2: number;
  preco_3: number;
  preco_extra: number; // por projeção a partir da 4ª
  preco_ecg: number;
};

export type TabelaParcial = { [K in keyof TabelaPreco]?: number | string | null };

export type TipoExame = "raio_x" | "ecg";

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Junta a tabela especial da clínica (campos vazios = usa padrão) com a padrão. */
export function tabelaDaClinica(padrao: TabelaParcial, especial?: TabelaParcial | null): TabelaPreco {
  const pega = (k: keyof TabelaPreco) => num(especial?.[k]) ?? num(padrao[k]) ?? 0;
  return {
    preco_1: pega("preco_1"),
    preco_2: pega("preco_2"),
    preco_3: pega("preco_3"),
    preco_extra: pega("preco_extra"),
    preco_ecg: pega("preco_ecg"),
  };
}

/** Valor base (sem plantão) do exame. */
export function valorBase(tipo: TipoExame, projecoes: number, t: TabelaPreco): number {
  if (tipo === "ecg") return t.preco_ecg;
  const p = Math.floor(projecoes);
  if (!p || p < 1) return 0;
  if (p === 1) return t.preco_1;
  if (p === 2) return t.preco_2;
  if (p === 3) return t.preco_3;
  return t.preco_3 + (p - 3) * t.preco_extra;
}

/** Valor final cobrado da clínica. Plantão multiplica (padrão: dobro). Plano não é cobrado. */
export function calcularValor(opts: {
  tipo: TipoExame;
  projecoes: number;
  plantao: boolean;
  plano?: boolean;
  tabela: TabelaPreco;
  multiplicadorPlantao?: number;
}): number {
  if (opts.plano) return 0;
  const base = valorBase(opts.tipo, opts.projecoes, opts.tabela);
  const mult = opts.plantao ? opts.multiplicadorPlantao ?? 2 : 1;
  return Math.round(base * mult * 100) / 100;
}

export const brl = (v: number | string | null | undefined) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
