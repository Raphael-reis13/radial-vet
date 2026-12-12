/** Soma meses a uma data AAAA-MM-DD mantendo o dia (31 vira o último dia do mês curto). */
export function somarMeses(iso: string, n: number) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

/** Vencimento padrão: dia configurado (máx. 28) do mês seguinte. Igual ao que o banco usa ao fechar. */
export function vencimentoPadrao(mes: string, dia: number | null | undefined) {
  const [a, m] = mes.split("-").map(Number);
  const d = Math.min(dia ?? 15, 28);
  const prox = new Date(Date.UTC(a, m, 1));
  return `${prox.getUTCFullYear()}-${String(prox.getUTCMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
