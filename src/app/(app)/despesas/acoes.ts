"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario, hojeISO } from "@/lib/dados";
import { somarMeses } from "@/lib/datas";

type Estado = { erro?: string; ok?: string };

const t = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};

const NOVA = "__nova__";
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Salvar despesa.
 * - Nova: "repetir_meses" cria a mesma despesa nos meses seguintes, todas com o mesmo serie_id.
 * - Edição de despesa de uma série: escopo "este" (só ela) ou "proximos" (ela e as seguintes da série).
 *   Se a data mudou, as seguintes acompanham (mantendo o intervalo de 1 mês entre elas).
 */
export async function salvarDespesa(_: Estado, f: FormData): Promise<Estado> {
  const { supabase } = await exigirUsuario();
  const id = t(f, "id");
  const descricao = t(f, "descricao");
  const textoValor = t(f, "valor");
  const valor = Number((textoValor ?? "").replace(",", "."));
  const data = t(f, "data") ?? hojeISO();
  if (!descricao) return { erro: "Informe a descrição." };
  if (!Number.isFinite(valor) || valor < 0 || textoValor === null) return { erro: "Informe o valor." };

  // Categoria: da lista, ou uma nova digitada (fica salva para as próximas vezes)
  let categoria = t(f, "categoria") ?? "Outros";
  if (categoria === NOVA) {
    const nova = t(f, "categoria_nova");
    if (!nova) return { erro: "Digite o nome da nova categoria." };
    categoria = maiuscula(nova);
    await supabase.from("categorias_despesa").insert({ nome: categoria }); // ignora erro: já existe ou migração 005 pendente
  }

  const pago = f.get("pago") === "on";
  const campos = { categoria, descricao, valor, observacoes: t(f, "observacoes") };

  if (id) {
    const { data: atual, error: eAtual } = await supabase.from("despesas").select("id, data, serie_id").eq("id", id).single();
    if (eAtual || !atual) return { erro: "Despesa não encontrada." };

    if (f.get("escopo") === "proximos" && atual.serie_id) {
      const { data: grupo, error } = await supabase
        .from("despesas").select("id, data").eq("serie_id", atual.serie_id).gte("data", atual.data).order("data").order("id");
      if (error) return { erro: error.message };
      const ids = (grupo ?? []).map((g) => g.id as string);
      const { error: e1 } = await supabase.from("despesas").update(campos).in("id", ids);
      if (e1) return { erro: e1.message };
      await supabase.from("despesas").update({ pago }).eq("id", id);
      if (data !== atual.data) {
        // a 1ª recebe a nova data e cada seguinte vem um mês depois da anterior
        const resultados = await Promise.all(ids.map((gid, i) => supabase.from("despesas").update({ data: somarMeses(data, i) }).eq("id", gid)));
        const falha = resultados.find((r) => r.error);
        if (falha?.error) return { erro: falha.error.message };
      }
      revalidatePath("/", "layout");
      return { ok: `${ids.length} despesa(s) atualizada(s).` };
    }

    const { error } = await supabase.from("despesas").update({ ...campos, data, pago }).eq("id", id);
    if (error) return { erro: error.message };
  } else {
    const repetir = Math.min(60, Math.max(0, Math.floor(Number(t(f, "repetir_meses") ?? 0)) || 0));
    const serie_id = repetir > 0 ? crypto.randomUUID() : null;
    const linhas = Array.from({ length: repetir + 1 }, (_, i) => ({
      ...campos,
      data: somarMeses(data, i),
      serie_id,
      pago: i === 0 ? pago : false,
    }));
    const { error } = await supabase.from("despesas").insert(linhas);
    if (error) {
      const semColuna = /serie_id/.test(error.message);
      return { erro: semColuna ? "Falta rodar a migração 005 no Supabase (supabase/migrations/005_...)." : error.message };
    }
  }
  revalidatePath("/", "layout");
  return { ok: id ? "Despesa atualizada." : "Despesa lançada." };
}

/** Excluir: escopo "este" (padrão), "proximos" (esta e as seguintes da série) ou "todas" (a série inteira). */
export async function excluirDespesa(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const escopo = String(f.get("escopo") ?? "este");
  const { data: atual } = await supabase.from("despesas").select("id, data, serie_id").eq("id", id).maybeSingle();
  if (!atual) return;
  if (atual.serie_id && escopo === "proximos") {
    await supabase.from("despesas").delete().eq("serie_id", atual.serie_id).gte("data", atual.data);
  } else if (atual.serie_id && escopo === "todas") {
    await supabase.from("despesas").delete().eq("serie_id", atual.serie_id);
  } else {
    await supabase.from("despesas").delete().eq("id", id);
  }
  revalidatePath("/", "layout");
}

/** Marca a despesa como paga ou volta para "a pagar" (só para conferência; não muda nenhum cálculo). */
export async function alternarPago(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const pago = f.get("pago") === "1";
  await supabase.from("despesas").update({ pago }).eq("id", id);
  revalidatePath("/", "layout");
}
