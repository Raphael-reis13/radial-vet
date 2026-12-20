"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario } from "@/lib/dados";
import { gerarCodigo, VALIDADE_CODIGO_MIN } from "@/lib/telegram/puro";

type Estado = { erro?: string; ok?: string };

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Confere a senha atual antes de qualquer troca sensível. */
async function senhaAtualConfere(email: string, senha: string) {
  const { supabase } = await exigirUsuario();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  return !error;
}

export async function trocarEmail(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, user } = await exigirUsuario();
  const novo = txt(f, "novo_email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novo)) return { erro: "Informe um e-mail válido." };
  if (novo === user.email.toLowerCase()) return { erro: "Esse já é o seu e-mail atual." };
  if (!(await senhaAtualConfere(user.email, String(f.get("senha_atual") ?? "")))) return { erro: "Senha atual incorreta." };
  const { error } = await supabase.auth.updateUser({ email: novo });
  if (error) return { erro: "Não foi possível pedir a troca: " + error.message };
  return { ok: `Enviamos um link de confirmação para ${novo}. O e-mail só muda depois que você clicar nele; até lá, continue entrando com o atual.` };
}

export async function trocarSenha(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, user } = await exigirUsuario();
  const nova = String(f.get("nova_senha") ?? "");
  if (nova.length < 8) return { erro: "A nova senha precisa ter pelo menos 8 caracteres." };
  if (nova !== String(f.get("repetir_senha") ?? "")) return { erro: "A confirmação não é igual à nova senha." };
  if (!(await senhaAtualConfere(user.email, String(f.get("senha_atual") ?? "")))) return { erro: "Senha atual incorreta." };
  const { error } = await supabase.auth.updateUser({ password: nova });
  if (error) return { erro: "Não foi possível trocar a senha: " + error.message };
  return { ok: "Senha alterada. Use a nova senha no próximo login." };
}

/** Telegram: gera um código (vale 15 min) para a pessoa mandar no bot e vincular o chat dela à conta. */
export async function gerarCodigoTelegram(): Promise<void> {
  const { supabase, user } = await exigirUsuario();
  if (user.anonimo) return;
  await supabase.from("telegram_codigos").delete().eq("usuario_id", user.id);
  const { error } = await supabase.from("telegram_codigos").insert({
    codigo: gerarCodigo(),
    usuario_id: user.id,
    expira_em: new Date(Date.now() + VALIDADE_CODIGO_MIN * 60_000).toISOString(),
  });
  if (error) console.error("[telegram] não gerou código:", error.message);
  revalidatePath("/", "layout");
}

/** Telegram: remove um vínculo (o bot deixa de aceitar mensagens desse celular). Sem `id`, remove todos do perfil. */
export async function desvincularTelegram(f: FormData): Promise<void> {
  const { supabase, user } = await exigirUsuario();
  const id = String(f.get("id") ?? "");
  const q = supabase.from("telegram_vinculos").delete().eq("usuario_id", user.id);
  await (id ? q.eq("id", id) : q);
  await supabase.from("telegram_codigos").delete().eq("usuario_id", user.id);
  revalidatePath("/", "layout");
}

/** Apaga os dados do sistema (só administrador). Os usuários e as configurações ficam. */
export async function zerarDados(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, perfil } = await exigirUsuario();
  if (perfil?.papel !== "admin") return { erro: "Só o administrador pode zerar os dados." };
  if (txt(f, "confirmacao").toUpperCase() !== "ZERAR") return { erro: "Palavra de confirmação incorreta." };

  const apagar = async (tabela: string) => {
    const { error } = await supabase.from(tabela).delete().not("id", "is", null);
    return error ? `${tabela}: ${error.message}` : null;
  };
  const erros: (string | null)[] = [];
  erros.push(await apagar("atendimentos"));
  erros.push(await apagar("fechamentos"));
  erros.push(await apagar("despesas"));
  if (f.get("cadastros") === "on") {
    erros.push(await apagar("clinicas"));
    erros.push(await apagar("laudistas"));
  }
  revalidatePath("/", "layout");
  const falhas = erros.filter(Boolean);
  if (falhas.length) return { erro: "Algumas partes não foram apagadas: " + falhas.join(" | ") };
  return { ok: "Dados zerados." };
}
