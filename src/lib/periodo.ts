import { dataBR, hojeISO, intervaloMes } from "./dados";
import { mesValido, nomeMes } from "./fechamento";

export type Params = { [k: string]: string | string[] | undefined };
export const primeiroParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export type Periodo = {
  tipo: "mes" | "ano" | "intervalo";
  mes: string; ano: number; intervaloDe: string; intervaloAte: string;
  de: string; ate: string; rotulo: string;
};

/** Lê o período da URL: mês inteiro, ano inteiro ou intervalo de datas (conforme o botão de rádio "tipo"). */
export function lerPeriodo(p: Params): Periodo {
  const hoje = hojeISO();
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const t = primeiroParam(p.tipo);
  const tipo = t === "ano" || t === "intervalo" ? t : "mes";
  const m = primeiroParam(p.mes);
  const mes = mesValido(m) ? m : hoje.slice(0, 7);
  const a = Number(primeiroParam(p.ano));
  const ano = Number.isInteger(a) && a >= 2000 && a <= 2100 ? a : Number(hoje.slice(0, 4));
  const deP = primeiroParam(p.de), ateP = primeiroParam(p.ate);
  const intervaloDe = deP && iso.test(deP) ? deP : `${hoje.slice(0, 7)}-01`;
  const intervaloAte = ateP && iso.test(ateP) ? ateP : hoje;
  const [de, ate] =
    tipo === "mes" ? [intervaloMes(mes).inicio, intervaloMes(mes).fim]
    : tipo === "ano" ? [`${ano}-01-01`, `${ano}-12-31`]
    : [intervaloDe, intervaloAte];
  const rotulo = tipo === "mes" ? nomeMes(mes) : tipo === "ano" ? String(ano) : `${dataBR(de)} a ${dataBR(ate)}`;
  return { tipo, mes, ano, intervaloDe, intervaloAte, de, ate, rotulo };
}
