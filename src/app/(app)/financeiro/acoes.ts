"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario, hojeISO } from "@/lib/dados";
import { buscarTudo } from "@/lib/paginacao";

/** Um clique: marca o fechamento como pago hoje, pelo total. Exige a NF já informada (regra do fechamento). */
export async function marcarFechamentoPago(f: FormData) {
  const { supabase } = await exigirUsuario();
  const id = String(f.get("id"));
  const { data: fech } = await supabase.from("fechamentos").select("numero_nf, data_envio_nf").eq("id", id).maybeSingle();
  if (!fech?.numero_nf) return; // sem NF: o botão nem aparece; a tela do fechamento pede o número
  const lista = await buscarTudo<{ valor: number }>((a, b) =>
    supabase.from("atendimentos").select("id, valor").eq("fechamento_id", id).order("id").range(a, b),
  );
  const valor_pago = Math.round(lista.reduce((s, a) => s + Number(a.valor), 0) * 100) / 100;
  const hoje = hojeISO();
  await supabase.from("fechamentos").update({
    status: "pago", data_pagamento: hoje, valor_pago, data_envio_nf: fech.data_envio_nf ?? hoje,
  }).eq("id", id);
  revalidatePath("/", "layout");
}

/** Para clínicas que pagam por exame (e o domiciliar): marca como pagos os atendimentos dela que ainda estão fora de fechamento. */
export async function marcarAvulsosPagos(f: FormData) {
  const { supabase } = await exigirUsuario();
  const clinica = String(f.get("clinica_id"));
  await supabase.from("atendimentos")
    .update({ status_cobranca: "pago", data_pagamento: hojeISO() })
    .eq("clinica_id", clinica).is("fechamento_id", null).neq("status_cobranca", "pago");
  revalidatePath("/", "layout");
}
