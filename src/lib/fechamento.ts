import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarTudo } from "./paginacao";
import { vencimentoPadrao } from "./datas";
import { carregarConfig, exigirUsuario, intervaloMes, type Atendimento, type Clinica, type Config } from "./dados";
import { totaisPagamento } from "./resumo";

export type StatusFechamento = "rascunho" | "enviado" | "conferido" | "nf_emitida" | "pago";

export const STATUS_FECHAMENTO: Record<StatusFechamento, string> = {
  rascunho: "Rascunho",
  enviado: "Enviado p/ conferência",
  conferido: "Conferido",
  nf_emitida: "NF emitida",
  pago: "Pago",
};

export const COR_FECHAMENTO: Record<StatusFechamento, string> = {
  rascunho: "bg-slate-100 text-slate-700",
  enviado: "bg-sky-100 text-sky-800",
  conferido: "bg-teal-100 text-teal-800",
  nf_emitida: "bg-violet-100 text-violet-800",
  pago: "bg-emerald-100 text-emerald-800",
};

export type Fechamento = {
  id: string;
  clinica_id: string;
  mes: string; // AAAA-MM
  status: StatusFechamento;
  numero_nf: string | null;
  data_envio_nf: string | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  valor_pago: number | null;
  observacoes: string | null;
};

export type LinhaAtendimento = Atendimento & {
  clinicas: { nome: string } | null;
  laudistas: { nome: string } | null;
};

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** "2026-12" -> "Dezembro de 2026" */
export function nomeMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

export const mesValido = (mes: string | undefined | null): mes is string => !!mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);

/** Texto das observações de uma linha (plantão, plano, valor ajustado). */
export function observacaoLinha(a: Pick<Atendimento, "plantao" | "plano" | "valor_ajustado" | "motivo_ajuste">) {
  const o: string[] = [];
  if (a.plantao) o.push("Plantão");
  if (a.plano) o.push("Plano");
  if (a.valor_ajustado) o.push(a.motivo_ajuste ? `Ajuste: ${a.motivo_ajuste}` : "Valor ajustado");
  return o.join(" · ");
}

export const descricaoExame = (a: Pick<Atendimento, "tipo_exame" | "projecoes" | "regiao">) =>
  a.tipo_exame === "ecg" ? "ECG" : `${a.projecoes} proj.${a.regiao ? ` (${a.regiao})` : ""}`;

export type FechamentoCompleto = {
  fechamento: Fechamento;
  clinica: Clinica;
  config: Config;
  atendimentos: LinhaAtendimento[];
  total: number;
  projecoes: number;
  /** Quanto já foi pago e quanto falta cobrar (total − pagos = pendente). */
  pagamento: ReturnType<typeof totaisPagamento>;
  /** Atendimentos do mês/clínica lançados depois do fechamento (ainda não incluídos). */
  naoIncluidos: number;
  /** Relatório de conferência de um mês que ainda não foi fechado (não existe fechamento gravado). */
  previa?: boolean;
};

/**
 * Relatório de cobrança de uma clínica num mês, mesmo sem fechar. Se o mês já foi fechado, usa o fechamento real
 * (mas lista todos os atendimentos do mês, inclusive os lançados depois).
 */
export async function carregarPrevia(clinicaId: string, mes: string, db?: SupabaseClient): Promise<FechamentoCompleto | null> {
  // Com `db` (o bot, que não tem login no navegador) usa esse cliente; senão, o do usuário logado.
  const supabase = db ?? (await exigirUsuario()).supabase;
  const { inicio, fim } = intervaloMes(mes);
  const [config, { data: clinica }, atendimentos, { data: real }] = await Promise.all([
    db ? db.from("configuracoes").select("*").eq("id", 1).single().then((r) => r.data as Config) : carregarConfig(),
    supabase.from("clinicas").select("*").eq("id", clinicaId).maybeSingle(),
    buscarTudo((de, ate) =>
      supabase.from("atendimentos").select("*, clinicas(nome), laudistas(nome)")
        .eq("clinica_id", clinicaId).gte("data", inicio).lte("data", fim)
        .order("data").order("hora", { nullsFirst: true }).order("id").range(de, ate),
    ),
    supabase.from("fechamentos").select("*").eq("clinica_id", clinicaId).eq("mes", mes).maybeSingle(),
  ]);
  if (!clinica) return null;
  const lista = atendimentos as unknown as LinhaAtendimento[];
  const fechamento: Fechamento = (real as Fechamento | null) ?? {
    id: "previa", clinica_id: clinicaId, mes, status: "rascunho", numero_nf: null, data_envio_nf: null,
    data_vencimento: vencimentoPadrao(mes, config.dia_vencimento), data_pagamento: null, valor_pago: null, observacoes: null,
  };
  return {
    fechamento, clinica: clinica as Clinica, config, atendimentos: lista,
    total: lista.reduce((s, a) => s + Number(a.valor), 0),
    projecoes: lista.reduce((s, a) => s + a.projecoes, 0),
    pagamento: totaisPagamento(lista),
    naoIncluidos: 0,
    previa: !real,
  };
}

/** Carrega um fechamento com a clínica, a empresa e todos os atendimentos (sem o limite de 1000). */
export async function carregarFechamento(id: string): Promise<FechamentoCompleto | null> {
  const { supabase } = await exigirUsuario();
  const { data: fechamento } = await supabase.from("fechamentos").select("*").eq("id", id).maybeSingle();
  if (!fechamento) return null;
  const f = fechamento as Fechamento;
  const { inicio, fim } = intervaloMes(f.mes);

  const [config, { data: clinica }, atendimentos, { count }] = await Promise.all([
    carregarConfig(),
    supabase.from("clinicas").select("*").eq("id", f.clinica_id).single(),
    buscarTudo((de, ate) =>
      supabase
        .from("atendimentos")
        .select("*, clinicas(nome), laudistas(nome)")
        .eq("fechamento_id", id)
        .order("data")
        .order("hora", { nullsFirst: true })
        .order("id")
        .range(de, ate),
    ),
    supabase
      .from("atendimentos")
      .select("id", { count: "exact", head: true })
      .eq("clinica_id", f.clinica_id)
      .gte("data", inicio)
      .lte("data", fim)
      .is("fechamento_id", null),
  ]);

  const lista = atendimentos as unknown as LinhaAtendimento[];
  return {
    fechamento: f,
    clinica: clinica as Clinica,
    config,
    atendimentos: lista,
    total: lista.reduce((s, a) => s + Number(a.valor), 0),
    projecoes: lista.reduce((s, a) => s + a.projecoes, 0),
    pagamento: totaisPagamento(lista),
    naoIncluidos: count ?? 0,
  };
}

/** Nome de arquivo seguro: "Radial Vet - Vetcenter - 2026-12". */
export const nomeArquivo = (clinica: string, mes: string) =>
  `Radial Vet - ${clinica} - ${mes}`.replace(/[^\p{L}\p{N} ._-]/gu, "").trim();
