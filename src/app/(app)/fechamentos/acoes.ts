"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirUsuario, hojeISO, intervaloMes } from "@/lib/dados";
import { mesValido, STATUS_FECHAMENTO, type StatusFechamento } from "@/lib/fechamento";
import { buscarTudo } from "@/lib/paginacao";
import { totaisPagamento } from "@/lib/resumo";

type Estado = { erro?: string; ok?: string };

const texto = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};

/** Fecha o mês de uma clínica: cria o fechamento e prende nele os atendimentos em aberto. */
export async function fecharClinica(f: FormData) {
  const { supabase } = await exigirUsuario();
  const clinica = String(f.get("clinica_id"));
  const mes = String(f.get("mes"));
  if (!mesValido(mes)) redirect("/fechamentos");

  const { data, error } = await supabase.rpc("criar_fechamento", { p_clinica: clinica, p_mes: mes });
  if (error) {
    // 23505 = já existe fechamento dessa clínica nesse mês: abre o existente
    if (error.code === "23505") {
      const { data: existente } = await supabase.from("fechamentos").select("id").eq("clinica_id", clinica).eq("mes", mes).single();
      if (existente) redirect(`/fechamentos/${existente.id}`);
    }
    redirect(`/fechamentos?mes=${mes}&erro=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/", "layout");
  redirect(`/fechamentos/${data}`);
}

/** Fecha, de uma vez, todas as clínicas do mês que ainda têm atendimentos em aberto. */
export async function fecharTodas(f: FormData) {
  const { supabase } = await exigirUsuario();
  const mes = String(f.get("mes"));
  if (!mesValido(mes)) redirect("/fechamentos");
  const { inicio, fim } = intervaloMes(mes);

  const abertos = await buscarTudo((de, ate) =>
    supabase.from("atendimentos").select("clinica_id").gte("data", inicio).lte("data", fim).is("fechamento_id", null).order("id").range(de, ate),
  );
  const clinicas = [...new Set(abertos.map((a) => a.clinica_id as string))];
  let falhas = 0;
  for (const clinica of clinicas) {
    const { error } = await supabase.rpc("criar_fechamento", { p_clinica: clinica, p_mes: mes });
    // se a clínica já tem fechamento no mês, só inclui os que sobraram
    if (error?.code === "23505") {
      const { data: ex } = await supabase.from("fechamentos").select("id").eq("clinica_id", clinica).eq("mes", mes).single();
      if (ex) await supabase.rpc("incluir_novos_atendimentos", { p_fechamento: ex.id });
    } else if (error) falhas++;
  }
  revalidatePath("/", "layout");
  redirect(`/fechamentos?mes=${mes}${falhas ? `&erro=${encodeURIComponent(`${falhas} clínica(s) não foram fechadas.`)}` : ""}`);
}

/** Salva status, nota fiscal e pagamento de um fechamento. */
export async function salvarFechamento(_: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const status = String(f.get("status")) as StatusFechamento;
  if (!(status in STATUS_FECHAMENTO)) return { erro: "Status inválido." };

  const numero_nf = texto(f, "numero_nf");
  let data_envio_nf = texto(f, "data_envio_nf");
  const data_vencimento = texto(f, "data_vencimento");
  let data_pagamento = texto(f, "data_pagamento");
  const vp = texto(f, "valor_pago");
  let valor_pago = vp === null ? null : Number(vp.replace(",", "."));
  if (valor_pago !== null && (!Number.isFinite(valor_pago) || valor_pago < 0)) return { erro: "Valor pago inválido." };

  if ((status === "nf_emitida" || status === "pago") && !numero_nf) return { erro: "Informe o número da nota fiscal." };
  if (status === "nf_emitida" || status === "pago") data_envio_nf ??= hojeISO();
  if (status === "pago") {
    data_pagamento ??= hojeISO();
    if (valor_pago === null) {
      // o que a clínica já pagou atendimento por atendimento não entra de novo: só o que ainda estava pendente
      const lista = await buscarTudo((de, ate) =>
        supabase.from("atendimentos").select("valor, status_cobranca, pago_via_fechamento").eq("fechamento_id", id).order("id").range(de, ate),
      );
      valor_pago = totaisPagamento(lista).esperadoNoFechamento;
    }
  } else {
    // voltou atrás (ex.: pago -> NF emitida): limpa os dados de pagamento
    data_pagamento = null;
    valor_pago = null;
  }

  const { error } = await supabase.from("fechamentos").update({
    status, numero_nf, data_envio_nf, data_vencimento, data_pagamento, valor_pago, observacoes: texto(f, "observacoes"),
  }).eq("id", id);
  if (error) return { erro: "Não foi possível salvar: " + error.message };

  revalidatePath("/", "layout");
  return { ok: "Salvo." };
}

/** Traz para o fechamento os atendimentos lançados depois dele. */
export async function incluirNovos(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  await supabase.rpc("incluir_novos_atendimentos", { p_fechamento: id });
  revalidatePath("/", "layout");
}

/** Desfaz o fechamento: os atendimentos voltam para "em aberto". */
export async function reabrirFechamento(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const { data } = await supabase.from("fechamentos").select("mes").eq("id", id).maybeSingle();
  await supabase.from("fechamentos").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect(`/fechamentos${data ? `?mes=${data.mes}` : ""}`);
}

/** Depois de enviar à clínica, passa de "rascunho" para "enviado" (não mexe se já estiver mais adiante). */
export async function marcarEnviado(id: string) {
  const { supabase } = await exigirUsuario();
  await supabase.from("fechamentos").update({ status: "enviado" }).eq("id", id).eq("status", "rascunho");
  revalidatePath("/", "layout");
}

/** Fecha o mês de um laudista (ou de todos): guarda quantos laudos e quanto era naquele momento. */
export async function fecharLaudistas(f: FormData) {
  const { supabase } = await exigirUsuario();
  const mes = String(f.get("mes"));
  const unico = String(f.get("laudista_id") ?? "");
  if (!mesValido(mes)) redirect("/fechamentos");
  const { inicio, fim } = intervaloMes(mes);
  const { carregarRepasses } = await import("@/lib/repasse");
  const dados = await carregarRepasses(inicio, fim);
  const linhas = dados.grupos
    .filter((g) => !unico || g.laudista.id === unico)
    .map((g) => ({ laudista_id: g.laudista.id, mes, qtd: g.atendimentos.length, total: g.total, fechado_em: new Date().toISOString() }));
  if (linhas.length > 0) {
    const { error } = await supabase.from("fechamentos_laudista").upsert(linhas, { onConflict: "laudista_id,mes" });
    if (error) redirect(`/fechamentos?mes=${mes}&erro=${encodeURIComponent("Rode a migração 007 no Supabase. " + error.message)}`);
  }
  revalidatePath("/fechamentos");
  redirect(`/fechamentos?mes=${mes}`);
}

/** Marca o repasse do mês como pago ao laudista (fecha o mês dele antes, se ainda não estiver fechado). */
export async function pagarLaudista(f: FormData) {
  const { supabase } = await exigirUsuario();
  const mes = String(f.get("mes"));
  const laudista = String(f.get("laudista_id"));
  if (!mesValido(mes)) redirect("/fechamentos");
  const { inicio, fim } = intervaloMes(mes);
  const { carregarRepasses } = await import("@/lib/repasse");
  const g = (await carregarRepasses(inicio, fim, laudista)).grupos[0];
  if (!g) redirect(`/fechamentos?mes=${mes}`);
  const { data: existente } = await supabase.from("fechamentos_laudista").select("id").eq("laudista_id", laudista).eq("mes", mes).maybeSingle();
  if (!existente) {
    await supabase.from("fechamentos_laudista").insert({ laudista_id: laudista, mes, qtd: g.atendimentos.length, total: g.total });
  }
  const { error } = await supabase.from("fechamentos_laudista").update({ pago: true, data_pagamento: hojeISO() }).eq("laudista_id", laudista).eq("mes", mes);
  if (error) redirect(`/fechamentos?mes=${mes}&erro=${encodeURIComponent("Rode a migração 010 no Supabase. " + error.message)}`);
  revalidatePath("/", "layout");
  redirect(`/fechamentos?mes=${mes}`);
}

/** Desfaz o "pago" do repasse (o mês continua fechado). */
export async function desfazerPagoLaudista(f: FormData) {
  const { supabase } = await exigirUsuario();
  const mes = String(f.get("mes"));
  const laudista = String(f.get("laudista_id"));
  await supabase.from("fechamentos_laudista").update({ pago: false, data_pagamento: null }).eq("laudista_id", laudista).eq("mes", mes);
  revalidatePath("/", "layout");
  redirect(`/fechamentos?mes=${mes}`);
}

/** Reabre o mês de um laudista (apaga a foto). */
export async function reabrirLaudista(f: FormData) {
  const { supabase } = await exigirUsuario();
  const mes = String(f.get("mes"));
  const laudista = String(f.get("laudista_id"));
  await supabase.from("fechamentos_laudista").delete().eq("laudista_id", laudista).eq("mes", mes);
  revalidatePath("/fechamentos");
  redirect(`/fechamentos?mes=${mes}`);
}
