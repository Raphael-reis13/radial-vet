"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario } from "@/lib/dados";

/** Volta os dados fictícios do visitante ao estado inicial (só vale para o visitante da demonstração). */
export async function reiniciarDemo() {
  const { supabase, user } = await exigirUsuario();
  if (!user.anonimo) return;
  await supabase.rpc("iniciar");
  revalidatePath("/", "layout");
}
