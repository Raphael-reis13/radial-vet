import { notFound } from "next/navigation";
import { carregarConfig, dataBR, exigirUsuario, hojeISO, type Atendimento, type Clinica, type Laudista } from "@/lib/dados";
import Link from "next/link";
import { FormularioAtendimento } from "../formulario";
import { carregarRegioesExtras } from "@/lib/regioes";
import { excluirAtendimento } from "../acoes";
import { BotaoExcluir } from "@/components/botao-excluir";
import { BotaoPagamento } from "../pagamento";
import { contasUsadas } from "@/lib/contas";
import { descricaoPagamento, rotuloNumero } from "@/lib/pagamento";

export default async function EditarAtendimento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirUsuario();
  const [config, { data: atendimento }, { data: clinicas }, { data: laudistas }, regioesExtras, contas] = await Promise.all([
    carregarConfig(),
    supabase.from("atendimentos").select("*").eq("id", id).maybeSingle(),
    supabase.from("clinicas").select("*").order("nome"),
    supabase.from("laudistas").select("*").order("nome"),
    carregarRegioesExtras(supabase),
    contasUsadas(supabase),
  ]);
  if (!atendimento) notFound();
  const a = atendimento as Atendimento;
  const hoje = hojeISO();
  const pago = a.status_cobranca === "pago";
  const textoPagamento = descricaoPagamento(a);

  return (
    <div className="space-y-4">
      <Link href="/atendimentos" className="inline-block text-sm text-turquesa hover:underline">← Voltar para atendimentos</Link>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-marinho">
            {a.numero ? <span className="mr-2 text-base font-semibold text-slate-400">{rotuloNumero(a.numero)}</span> : null}{a.animal_nome}
          </h1>
          <p className="text-sm text-slate-500">
            Atendimento de {dataBR(a.data)} · lançado em {dataBR(a.criado_em)}
            {a.atualizado_em !== a.criado_em && <> · alterado em {dataBR(a.atualizado_em)}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <BotaoPagamento id={a.id} nome={a.animal_nome} hoje={hoje} pago={pago} viaFechamento={a.pago_via_fechamento}
            dados={{ forma_pagamento: a.forma_pagamento, conta_recebimento: a.conta_recebimento, obs_pagamento: a.obs_pagamento, data_pagamento: a.data_pagamento }}
            classe={pago ? "selo bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "btn-primario"} />
          <form action={excluirAtendimento}>
            <input type="hidden" name="id" value={a.id} />
            <BotaoExcluir mensagem={`Excluir o atendimento de ${a.animal_nome}?`} />
          </form>
        </div>
      </div>
      {pago && textoPagamento && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">✅ Pago: {textoPagamento}{a.obs_pagamento ? ` · ${a.obs_pagamento}` : ""}</p>}
      <FormularioAtendimento
        atendimento={a}
        clinicas={(clinicas ?? []) as Clinica[]}
        laudistas={(laudistas ?? []) as Laudista[]}
        config={config}
        regioesExtras={regioesExtras}
        contas={contas}
        hoje={hoje}
      />
    </div>
  );
}
