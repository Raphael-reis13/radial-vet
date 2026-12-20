"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/dados";

export type EstadoCadastro = { erro?: string; ok?: string; id?: string };

const t = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const n = (f: FormData, k: string) => {
  const v = t(f, k);
  if (v === null) return null;
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) ? x : null;
};

// ---------------- Clínicas ----------------
export async function salvarClinica(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase } = await exigirUsuario();
  const id = t(f, "id");
  const nome = t(f, "nome");
  if (!nome) return { erro: "Informe o nome da clínica." };
  const registro = {
    nome,
    tipo: f.get("tipo") === "domiciliar" ? "domiciliar" : "clinica",
    cnpj: t(f, "cnpj"),
    endereco: t(f, "endereco"),
    responsavel: t(f, "responsavel"),
    telefone: t(f, "telefone"),
    email: t(f, "email"),
    observacoes: t(f, "observacoes"),
    ativo: id ? f.get("ativo") === "on" : true,
    preco_1: n(f, "preco_1"),
    preco_2: n(f, "preco_2"),
    preco_3: n(f, "preco_3"),
    preco_extra: n(f, "preco_extra"),
    preco_ecg: n(f, "preco_ecg"),
  };
  const comCondicao = { ...registro, condicao_pagamento: t(f, "condicao_pagamento") };
  const gravar = (r: Record<string, unknown>) =>
    id ? supabase.from("clinicas").update(r).eq("id", id) : supabase.from("clinicas").insert(r);
  let { error } = await gravar(comCondicao);
  // migração 010 ainda não rodada: salva o resto normalmente, sem a condição de pagamento
  if (error && /condicao_pagamento/i.test(error.message)) ({ error } = await gravar(registro));
  if (error) return { erro: error.code === "23505" ? "Já existe uma clínica com esse nome." : error.message };
  revalidatePath("/", "layout");
  if (f.get("modal") === "1") return { ok: "Clínica cadastrada." };
  redirect("/clinicas");
}

// ---------------- Laudistas ----------------
export async function salvarLaudista(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase } = await exigirUsuario();
  const id = t(f, "id");
  const nome = t(f, "nome");
  const valor_laudo = n(f, "valor_laudo");
  if (!nome) return { erro: "Informe o nome." };
  if (valor_laudo === null) return { erro: "Informe o valor por laudo." };
  const autonomo = f.get("autonomo") === "on";
  const documento = (t(f, "documento") ?? "").replace(/\D/g, "") || null;
  if (autonomo && documento && documento.length !== 11 && documento.length !== 14)
    return { erro: "CPF tem 11 dígitos e CNPJ tem 14. Confira o número." };
  const registro = {
    nome,
    telefone: t(f, "telefone"),
    email: t(f, "email"),
    valor_laudo,
    ativo: id ? f.get("ativo") === "on" : true,
    autonomo,
    empresa: autonomo ? null : t(f, "empresa"),
    documento: autonomo ? documento : null,
  };
  const { data: salvo, error } = id
    ? await supabase.from("laudistas").update(registro).eq("id", id).select("id").single()
    : await supabase.from("laudistas").insert(registro).select("id").single();
  if (error) return { erro: error.code === "23505" ? "Já existe um laudista com esse nome." : error.message };
  revalidatePath("/", "layout");
  return { ok: id ? "Laudista atualizado." : "Laudista cadastrado.", id: salvo?.id };
}

// ---------------- Configurações ----------------
export async function salvarConfiguracoes(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase, perfil } = await exigirUsuario();
  if (perfil?.papel !== "admin") return { erro: "Só o administrador pode alterar as configurações." };
  const obrig = ["preco_1", "preco_2", "preco_3", "preco_extra", "preco_ecg", "multiplicador_plantao", "valor_laudo_padrao", "aliquota_imposto", "dia_vencimento"];
  const valores: Record<string, number> = {};
  for (const k of obrig) {
    const v = n(f, k);
    if (v === null) return { erro: "Preencha todos os valores numéricos." };
    valores[k] = v;
  }
  const { error } = await supabase
    .from("configuracoes")
    .update({
      ...valores,
      empresa_nome: t(f, "empresa_nome") ?? "Radial Vet",
      empresa_cnpj: t(f, "empresa_cnpj"),
      empresa_telefone: t(f, "empresa_telefone"),
      empresa_email: t(f, "empresa_email"),
      chave_pix: t(f, "chave_pix"),
      dados_bancarios: t(f, "dados_bancarios"),
      imposto_modo: t(f, "imposto_modo") === "fixo" ? "fixo" : "simples",
      simples_anexo: t(f, "simples_anexo") === "5" ? "5" : "3",
      pro_labore: n(f, "pro_labore") ?? 0,
      faturamento_mensal_anterior: n(f, "faturamento_mensal_anterior") ?? 0,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) return { erro: /column/i.test(error.message) ? "Rode as migrações 008 e 015 no Supabase antes de salvar. " + error.message : error.message };
  revalidatePath("/", "layout");
  return { ok: "Configurações salvas." };
}

export async function salvarPerfil(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase, user, perfil } = await exigirUsuario();
  const id = t(f, "id") ?? user.id;
  if (id !== user.id && perfil?.papel !== "admin") return { erro: "Sem permissão." };
  const dados: Record<string, unknown> = { nome: t(f, "nome") ?? "" };
  if (perfil?.papel === "admin" && id !== user.id) {
    dados.papel = f.get("papel") === "admin" ? "admin" : "funcionario";
    dados.ativo = f.get("ativo") === "on";
  }
  const { error } = await supabase.from("perfis").update(dados).eq("id", id);
  if (error) return { erro: error.message };
  revalidatePath("/", "layout");
  return { ok: "Usuário atualizado." };
}

// Números de WhatsApp que poderão lançar atendimentos (usado na V3)
export async function adicionarWhatsapp(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase, user } = await exigirUsuario();
  const numero = String(f.get("numero") ?? "").replace(/\D/g, "");
  if (numero.length < 12) return { erro: "Use o formato com DDI e DDD, ex.: 55 31 99999-9999." };
  const { error } = await supabase.from("whatsapp_autorizados").insert({ numero, usuario_id: t(f, "usuario_id") ?? user.id });
  if (error) return { erro: error.code === "23505" ? "Esse número já está cadastrado." : error.message };
  revalidatePath("/configuracoes");
  return { ok: "Número autorizado." };
}

export async function removerWhatsapp(f: FormData) {
  const { supabase } = await exigirUsuario();
  await supabase.from("whatsapp_autorizados").delete().eq("id", String(f.get("id")));
  revalidatePath("/configuracoes");
}

// ---------------- Regiões de raio-x personalizadas ----------------
export async function adicionarRegiao(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase } = await exigirUsuario();
  const nome = t(f, "nome");
  if (!nome) return { erro: "Digite o nome da região." };
  const { error } = await supabase.from("regioes").insert({ nome: nome.charAt(0).toUpperCase() + nome.slice(1) });
  if (error) return { erro: error.code === "23505" ? "Essa região já existe." : error.message };
  revalidatePath("/", "layout");
  return { ok: "Região adicionada." };
}

export async function removerRegiao(f: FormData) {
  const { supabase } = await exigirUsuario();
  await supabase.from("regioes").delete().eq("id", String(f.get("id")));
  revalidatePath("/", "layout");
}

// ---------------- Excluir cadastros ----------------
// Só o administrador exclui. Quem já tem atendimentos não pode ser apagado (o histórico, o fechamento e o
// repasse dependem dele): nesse caso o sistema orienta a desativar.
export async function excluirLaudista(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase, perfil } = await exigirUsuario();
  if (perfil?.papel !== "admin") return { erro: "Só o administrador pode excluir laudistas." };
  const id = String(f.get("id"));
  const { count } = await supabase.from("atendimentos").select("id", { count: "exact", head: true }).eq("laudista_id", id);
  if (count) return { erro: `Este laudista tem ${count} atendimento(s) no histórico e não pode ser excluído. Use "Ativo" desmarcado para tirá-lo das listas.` };
  const { error } = await supabase.from("laudistas").delete().eq("id", id);
  if (error) return { erro: error.code === "23503" ? "Este laudista está em uso e não pode ser excluído. Desative-o." : error.message };
  revalidatePath("/", "layout");
  redirect("/laudistas");
}

export async function excluirClinica(_: EstadoCadastro, f: FormData): Promise<EstadoCadastro> {
  const { supabase, perfil } = await exigirUsuario();
  if (perfil?.papel !== "admin") return { erro: "Só o administrador pode excluir clínicas." };
  const id = String(f.get("id"));
  const [{ count: atend }, { count: fech }] = await Promise.all([
    supabase.from("atendimentos").select("id", { count: "exact", head: true }).eq("clinica_id", id),
    supabase.from("fechamentos").select("id", { count: "exact", head: true }).eq("clinica_id", id),
  ]);
  if (atend || fech)
    return { erro: `Esta clínica tem ${atend ?? 0} atendimento(s) e ${fech ?? 0} fechamento(s) no histórico e não pode ser excluída. Desmarque "Clínica ativa" para tirá-la das listas.` };
  const { error } = await supabase.from("clinicas").delete().eq("id", id);
  if (error) return { erro: error.code === "23503" ? "Esta clínica está em uso e não pode ser excluída. Desative-a." : error.message };
  revalidatePath("/", "layout");
  redirect("/clinicas");
}
