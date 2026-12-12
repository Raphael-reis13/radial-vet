"use server";

import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export type EstadoDemo = { erro?: string };

/**
 * Abre uma demonstração PRIVADA: cria um usuário anônimo só deste visitante e carrega nele os dados fictícios.
 * Cada visitante tem a sua cópia; ninguém enxerga ou estraga o que o outro fez.
 */
export async function entrarNaDemo(): Promise<EstadoDemo> {
  const supabase = await criarClienteServidor({ demo: true });
  const { error } = await supabase.auth.signInAnonymously();
  if (error) return { erro: "Não foi possível abrir a demonstração: " + error.message };
  const { error: falha } = await supabase.rpc("iniciar");
  if (falha) {
    await supabase.auth.signOut();
    return { erro: "Não foi possível preparar os dados da demonstração: " + falha.message };
  }
  redirect("/");
}
