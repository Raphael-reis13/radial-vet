import { cache } from "react";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "./supabase/server";
import type { TabelaParcial } from "./precos";

export type Config = TabelaParcial & {
  empresa_nome: string;
  empresa_cnpj: string | null;
  empresa_telefone: string | null;
  empresa_email: string | null;
  multiplicador_plantao: number;
  valor_laudo_padrao: number;
  aliquota_imposto: number;
  imposto_modo?: "simples" | "fixo";
  simples_anexo?: "3" | "5";
  pro_labore?: number;
  faturamento_mensal_anterior?: number;
  dia_vencimento: number;
  chave_pix: string | null;
  /** Dados para transferência bancária (texto livre, uma informação por linha). Vem da migração 015. */
  dados_bancarios?: string | null;
};

export type Clinica = TabelaParcial & {
  id: string;
  nome: string;
  tipo: "clinica" | "domiciliar";
  cnpj: string | null;
  endereco: string | null;
  responsavel: string | null;
  telefone: string | null;
  email: string | null;
  observacoes: string | null;
  /** Como a clínica paga (texto livre): "Pix a cada exame", "Boleto no fim do mês"... Vem da migração 010. */
  condicao_pagamento?: string | null;
  ativo: boolean;
};

export type Laudista = {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  valor_laudo: number;
  ativo: boolean;
  autonomo: boolean;
  empresa: string | null;
  documento: string | null;
};

export type Atendimento = {
  id: string;
  data: string;
  hora: string | null;
  clinica_id: string;
  animal_nome: string;
  especie: string | null;
  raca: string | null;
  idade: string | null;
  peso_kg: number | null;
  tutor_nome: string | null;
  tutor_telefone: string | null;
  veterinario_solicitante: string | null;
  tipo_exame: "raio_x" | "ecg";
  regiao: string | null;
  projecoes: number;
  plantao: boolean;
  plano: boolean;
  valor: number;
  valor_ajustado: boolean;
  motivo_ajuste: string | null;
  laudista_id: string | null;
  valor_laudo: number;
  laudo_status: "pendente" | "enviado";
  laudo_data: string | null;
  status_cobranca: "aberto" | "fechado" | "nf_emitida" | "pago";
  /** Número sequencial do atendimento ("ordem de serviço"). Vem da migração 014. */
  numero?: number;
  /** Como foi pago (migrações 010 e 014). */
  data_pagamento?: string | null;
  forma_pagamento?: string | null;
  conta_recebimento?: string | null;
  obs_pagamento?: string | null;
  /** true = quitado junto com o fechamento; false = pago individualmente. */
  pago_via_fechamento?: boolean;
  observacoes: string | null;
  origem: string;
  fechamento_id: string | null;
  criado_em: string;
  atualizado_em: string;
};

/**
 * Garante usuário logado e ativo; devolve o cliente e o perfil.
 * - cache(): layout e página chamam isto na mesma requisição, mas só a primeira vai ao banco.
 * - getClaims(): confere a assinatura do login no próprio servidor (sem ir ao Supabase),
 *   ao contrário de getUser(), que faz uma chamada de rede a cada vez.
 */
export const exigirUsuario = cache(async () => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");
  const user = { id: claims.sub, email: (claims.email as string | undefined) ?? "", anonimo: (claims as { is_anonymous?: boolean }).is_anonymous === true };
  type Perfil = { id: string; nome: string; papel: string; ativo: boolean };
  let { data: perfil } = await supabase.from("perfis").select("*").eq("id", user.id).maybeSingle();
  if (!perfil) {
    // Usuário sem linha em "perfis" (criado antes do gatilho, por exemplo): a função do banco cria a que falta (migração 005).
    await supabase.rpc("garantir_perfil");
    ({ data: perfil } = await supabase.from("perfis").select("*").eq("id", user.id).maybeSingle());
  }
  // Se mesmo assim não existir (migração 005 ainda não rodou), mostra ao menos o nome pelo e-mail.
  const final: Perfil = (perfil as Perfil | null) ?? { id: user.id, nome: user.email.split("@")[0], papel: "funcionario", ativo: true };
  return { supabase, user, perfil: final };
});

export const carregarConfig = cache(async (): Promise<Config> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("configuracoes").select("*").eq("id", 1).single();
  return data as Config;
});

export const STATUS_COBRANCA: Record<Atendimento["status_cobranca"], string> = {
  aberto: "Em aberto",
  fechado: "Fechado",
  nf_emitida: "NF emitida",
  pago: "Pago",
};

export const hojeISO = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD

export const dataBR = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "";

/** Primeiro e último dia do mês (AAAA-MM) em ISO. */
export function intervaloMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const fim = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(fim).padStart(2, "0")}` };
}
