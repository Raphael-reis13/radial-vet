"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { carregarConfig, exigirUsuario, hojeISO } from "@/lib/dados";
import { carregarRegioesExtras, REGIOES_PADRAO } from "@/lib/regioes";
import { calcularValor, tabelaDaClinica, type TipoExame } from "@/lib/precos";

export type EstadoForm = { erro?: string; ok?: boolean; continuar?: boolean; vez?: number };

const texto = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const numero = (f: FormData, k: string) => {
  const v = texto(f, k);
  if (v === null) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/** "8" + "anos" -> "8 anos" (singular quando for 1). */
function idadeTexto(f: FormData) {
  const n = numero(f, "idade_num");
  if (n === null || n < 0) return null;
  const q = Math.floor(n);
  const u = f.get("idade_unid");
  const [um, varios] = u === "meses" ? ["mês", "meses"] : u === "dias" ? ["dia", "dias"] : ["ano", "anos"];
  return q + " " + (q === 1 ? um : varios);
}

const primeiraMaiuscula = (t: string | null) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

export async function salvarAtendimento(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirUsuario();
  const id = texto(f, "id");

  const clinica_id = texto(f, "clinica_id");
  const animal_nome = texto(f, "animal_nome");
  const data = texto(f, "data");
  const tipo_exame = (texto(f, "tipo_exame") ?? "raio_x") as TipoExame;
  const projecoes = Math.max(0, Math.floor(numero(f, "projecoes") ?? 0));
  const plantao = f.get("plantao") === "on";

  if (!clinica_id) return { erro: "Escolha a clínica." };
  if (!animal_nome) return { erro: "Informe o nome do animal." };
  if (!data) return { erro: "Informe a data." };
  if (tipo_exame === "raio_x" && projecoes < 1) return { erro: "Raio-x precisa de pelo menos 1 projeção." };
  if (!id) {
    if (!texto(f, "especie")) return { erro: "Informe a espécie." };
    if (!texto(f, "raca")) return { erro: "Informe a raça." };
    if (!texto(f, "idade_num")) return { erro: "Informe a idade." };
    if (tipo_exame === "raio_x" && !texto(f, "regiao")) return { erro: "Informe a região." };
    if (!texto(f, "laudista_id")) return { erro: "Escolha o laudista." };
  }

  const [config, { data: clinica }] = await Promise.all([
    carregarConfig(),
    supabase.from("clinicas").select("*").eq("id", clinica_id).single(),
  ]);
  if (!clinica) return { erro: "Clínica não encontrada." };

  // Na edição, preserva os valores gravados se nada que afeta o preço mudou
  // (mudança de tabela não altera atendimentos já lançados).
  const { data: anterior } = id
    ? await supabase.from("atendimentos").select("*").eq("id", id).single()
    : { data: null };

  // Valor: calculado pela tabela, a não ser que o usuário tenha ajustado manualmente.
  const valor_ajustado = f.get("valor_ajustado") === "on";
  const mesmoExame =
    anterior &&
    !anterior.valor_ajustado &&
    anterior.clinica_id === clinica_id &&
    anterior.tipo_exame === tipo_exame &&
    (tipo_exame === "ecg" || anterior.projecoes === projecoes) &&
    anterior.plantao === plantao;
  const valorCalculado = mesmoExame
    ? Number(anterior.valor)
    : calcularValor({
        tipo: tipo_exame,
        projecoes,
        plantao,
        tabela: tabelaDaClinica(config, clinica),
        multiplicadorPlantao: Number(config.multiplicador_plantao),
      });
  const valorManual = numero(f, "valor");
  if (valor_ajustado && valorManual === null) return { erro: "Informe o valor ajustado." };
  const motivo_ajuste = valor_ajustado ? texto(f, "motivo_ajuste") : null;

  // Repasse ao laudista: valor do cadastro dele, ou ajuste manual.
  const laudista_id = texto(f, "laudista_id");
  let valor_laudo = 0;
  if (laudista_id) {
    const manual = numero(f, "valor_laudo");
    if (manual !== null && f.get("valor_laudo_ajustado") === "on") valor_laudo = manual;
    else if (anterior && anterior.laudista_id === laudista_id) valor_laudo = Number(anterior.valor_laudo);
    else {
      const { data: l } = await supabase.from("laudistas").select("valor_laudo").eq("id", laudista_id).single();
      valor_laudo = Number(l?.valor_laudo ?? config.valor_laudo_padrao);
    }
  }

  const laudo_status = f.get("laudo_status") === "enviado" ? "enviado" : "pendente";

  const registro = {
    data,
    hora: texto(f, "hora"),
    clinica_id,
    animal_nome,
    especie: texto(f, "especie"),
    raca: texto(f, "raca"),
    idade: idadeTexto(f),
    peso_kg: numero(f, "peso_kg"),
    tutor_nome: texto(f, "tutor_nome"),
    tutor_telefone: texto(f, "tutor_telefone"),
    veterinario_solicitante: texto(f, "veterinario_solicitante"),
    tipo_exame,
    regiao: tipo_exame === "raio_x" ? primeiraMaiuscula(texto(f, "regiao")) : null,
    projecoes: tipo_exame === "raio_x" ? projecoes : 0,
    plantao,
    valor: valor_ajustado ? valorManual! : valorCalculado,
    valor_ajustado,
    motivo_ajuste,
    laudista_id,
    valor_laudo,
    laudo_status,
    laudo_data: laudo_status === "enviado" ? texto(f, "laudo_data") ?? data : null,
    // atendimento já dentro de um fechamento não envia este campo (a cobrança segue o fechamento)
    ...(f.has("status_cobranca") || !id ? { status_cobranca: (texto(f, "status_cobranca") ?? "aberto") as string } : {}),
    observacoes: texto(f, "observacoes"),
  };

  const { data: salvo, error } = id
    ? await supabase.from("atendimentos").update(registro).eq("id", id).select("id").single()
    : await supabase.from("atendimentos").insert(registro).select("id").single();
  if (error) return { erro: "Não foi possível salvar: " + error.message };
  if (salvo && "status_cobranca" in registro) await registrarDataPagamento(supabase, salvo.id as string, String(registro.status_cobranca));

  // região digitada à mão vira opção nas próximas vezes (ignora erro: já existe, ou migração 004 ainda não rodou)
  if (registro.regiao && !REGIOES_PADRAO.includes(registro.regiao)) await supabase.from("regioes").insert({ nome: registro.regiao });

  revalidatePath("/", "layout");
  if (f.get("modal") === "1") return { ok: true, continuar: f.get("continuar") === "1" };
  redirect(f.get("continuar") === "1" ? `/atendimentos/novo?salvo=${Date.now()}` : "/atendimentos?salvo=1");
}

export async function excluirAtendimento(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  await supabase.from("atendimentos").delete().eq("id", id);
  revalidatePath("/", "layout");
  if (f.get("modal") === "1") return;
  redirect("/atendimentos");
}

export async function marcarLaudoEnviado(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  await supabase
    .from("atendimentos")
    .update({ laudo_status: "enviado", laudo_data: new Date().toISOString().slice(0, 10) })
    .eq("id", id);
  revalidatePath("/", "layout");
}

export async function alterarLaudo(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const enviado = f.get("status") === "enviado";
  await supabase
    .from("atendimentos")
    .update({ laudo_status: enviado ? "enviado" : "pendente", laudo_data: enviado ? new Date().toISOString().slice(0, 10) : null })
    .eq("id", id);
  revalidatePath("/", "layout");
}

/** Muda a cobrança de um atendimento solto. Se ele já está num fechamento, quem manda é o fechamento. */
export async function alterarCobranca(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const status = String(f.get("status"));
  if (!["aberto", "fechado", "nf_emitida", "pago"].includes(status)) return;
  const { data } = await supabase.from("atendimentos").select("fechamento_id").eq("id", id).single();
  if (data?.fechamento_id) return;
  await supabase.from("atendimentos").update({ status_cobranca: status }).eq("id", id);
  await registrarDataPagamento(supabase, id, status);
  revalidatePath("/", "layout");
}

/**
 * Guarda a data em que um atendimento avulso foi pago (para o caixa) e limpa se deixou de estar pago.
 * Não derruba o salvamento se a migração 010 ainda não foi rodada.
 */
async function registrarDataPagamento(supabase: Awaited<ReturnType<typeof exigirUsuario>>["supabase"], id: string, status: string) {
  try {
    if (status === "pago") await supabase.from("atendimentos").update({ data_pagamento: hojeISO() }).eq("id", id).is("data_pagamento", null);
    else await supabase.from("atendimentos").update({ data_pagamento: null }).eq("id", id);
  } catch {
    /* sem a coluna: o caixa usa a data do atendimento */
  }
}

/** Dados para montar o formulário de novo atendimento dentro da janela (buscados só quando ela abre). */
export async function carregarDadosFormulario() {
  const { supabase } = await exigirUsuario();
  const [config, { data: clinicas }, { data: laudistas }, regioesExtras] = await Promise.all([
    carregarConfig(),
    supabase.from("clinicas").select("*").eq("ativo", true).order("nome"),
    supabase.from("laudistas").select("*").eq("ativo", true).order("nome"),
    carregarRegioesExtras(supabase),
  ]);
  return { config, clinicas: clinicas ?? [], laudistas: laudistas ?? [], regioesExtras, hoje: hojeISO() };
}
