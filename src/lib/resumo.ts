// Contas do financeiro que não dependem do banco (por isso têm teste).

/** Soma o faturado em "já recebido" (cobrança paga) e "falta receber" (o resto). */
export function separarRecebido(lista: { valor: number | string; status_cobranca: string }[]) {
  let recebido = 0;
  let aReceber = 0;
  for (const a of lista) {
    if (a.status_cobranca === "pago") recebido += Number(a.valor);
    else aReceber += Number(a.valor);
  }
  return { recebido: arred(recebido), aReceber: arred(aReceber) };
}

export const arred = (n: number) => Math.round(n * 100) / 100;

/** "62,4%": quanto `parte` representa de `total`. Sem faturamento (total zero) não dá para calcular: devolve "—". */
export function percentual(parte: number, total: number): string {
  if (!(total > 0)) return "—";
  return (parte / total * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
}

type LinhaPaga = { valor: number | string; status_cobranca: string; pago_via_fechamento?: boolean | null };

/**
 * Quanto do total já foi pago e quanto falta cobrar (total − pagos = pendente).
 * `pagoAntes` é o que foi pago individualmente (fora do pagamento do fechamento): é o que o fechamento
 * não vai receber de novo, então `esperadoNoFechamento` = total − pagoAntes.
 */
export function totaisPagamento(lista: LinhaPaga[]) {
  let total = 0, pago = 0, pagoAntes = 0, qtdPagos = 0;
  for (const a of lista) {
    const v = Number(a.valor);
    total += v;
    if (a.status_cobranca === "pago") {
      pago += v; qtdPagos++;
      if (!a.pago_via_fechamento) pagoAntes += v;
    }
  }
  return {
    total: arred(total), pago: arred(pago), pendente: arred(total - pago), qtdPagos,
    pagoAntes: arred(pagoAntes), esperadoNoFechamento: arred(total - pagoAntes),
  };
}

/** Saldo de caixa: o que entrou menos o que de fato saiu (repasses e despesas pagos). */
export function saldoCaixa(c: { entrou: number; repassesPagos: number; despesasPagas: number }) {
  return arred(c.entrou - c.repassesPagos - c.despesasPagas);
}

/** Diferença entre dois meses. `percentual` é null quando o mês anterior foi zero (não dá para comparar). */
export function comparar(atual: number, anterior: number) {
  const diferenca = arred(atual - anterior);
  return { diferenca, percentual: anterior > 0 ? Math.round((diferenca / anterior) * 100) : null };
}

export type FechamentoAberto = {
  id: string; clinica_id: string; mes: string; status: string; numero_nf: string | null; data_vencimento: string | null; total: number;
};
export type AvulsoAberto = { clinica_id: string; qtd: number; total: number };
export type ClinicaBasica = { id: string; nome: string; condicao_pagamento?: string | null };

export type LinhaReceber = {
  chave: string;
  tipo: "fechamento" | "avulso";
  clinicaId: string;
  clinica: string;
  condicao: string | null;
  fechamentoId: string | null;
  mes: string | null;
  status: string | null;
  temNF: boolean;
  qtd: number | null;
  vencimento: string | null;
  vencido: boolean;
  total: number;
};

/**
 * Monta "quem ainda deve": cada fechamento não pago e, por clínica, os atendimentos ainda sem fechamento.
 * Ordena vencidos primeiro e depois pelo vencimento mais antigo; avulsos (sem vencimento) vão por último.
 */
export function montarReceber(fechamentos: FechamentoAberto[], avulsos: AvulsoAberto[], clinicas: ClinicaBasica[], hoje: string) {
  const porId = new Map(clinicas.map((c) => [c.id, c]));
  const linhas: LinhaReceber[] = [];
  for (const f of fechamentos) {
    if (f.total <= 0) continue;
    const c = porId.get(f.clinica_id);
    linhas.push({
      chave: `f-${f.id}`, tipo: "fechamento", clinicaId: f.clinica_id, clinica: c?.nome ?? "—", condicao: c?.condicao_pagamento ?? null,
      fechamentoId: f.id, mes: f.mes, status: f.status, temNF: !!f.numero_nf, qtd: null,
      vencimento: f.data_vencimento, vencido: !!f.data_vencimento && f.data_vencimento < hoje, total: arred(f.total),
    });
  }
  for (const a of avulsos) {
    if (a.total <= 0) continue;
    const c = porId.get(a.clinica_id);
    linhas.push({
      chave: `a-${a.clinica_id}`, tipo: "avulso", clinicaId: a.clinica_id, clinica: c?.nome ?? "—", condicao: c?.condicao_pagamento ?? null,
      fechamentoId: null, mes: null, status: null, temNF: false, qtd: a.qtd,
      vencimento: null, vencido: false, total: arred(a.total),
    });
  }
  linhas.sort((x, y) => {
    if (x.vencido !== y.vencido) return x.vencido ? -1 : 1;
    if (x.vencimento && y.vencimento) return x.vencimento.localeCompare(y.vencimento);
    if (x.vencimento) return -1;
    if (y.vencimento) return 1;
    return x.clinica.localeCompare(y.clinica, "pt-BR");
  });

  const total = arred(linhas.reduce((s, l) => s + l.total, 0));
  const vencido = arred(linhas.filter((l) => l.vencido).reduce((s, l) => s + l.total, 0));
  const porClinica = new Map<string, { clinicaId: string; nome: string; total: number; vencido: number }>();
  for (const l of linhas) {
    const g = porClinica.get(l.clinicaId) ?? { clinicaId: l.clinicaId, nome: l.clinica, total: 0, vencido: 0 };
    g.total = arred(g.total + l.total);
    if (l.vencido) g.vencido = arred(g.vencido + l.total);
    porClinica.set(l.clinicaId, g);
  }
  return { linhas, total, vencido, porClinica: [...porClinica.values()].sort((a, b) => b.total - a.total) };
}
