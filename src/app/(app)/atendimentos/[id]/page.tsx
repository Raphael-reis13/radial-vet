import { notFound } from "next/navigation";
import { carregarConfig, dataBR, exigirUsuario, hojeISO, type Atendimento, type Clinica, type Laudista } from "@/lib/dados";
import Link from "next/link";
import { FormularioAtendimento } from "../formulario";
import { carregarRegioesExtras } from "@/lib/regioes";
import { excluirAtendimento } from "../acoes";
import { BotaoExcluir } from "@/components/botao-excluir";

export default async function EditarAtendimento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirUsuario();
  const [config, { data: atendimento }, { data: clinicas }, { data: laudistas }, regioesExtras] = await Promise.all([
    carregarConfig(),
    supabase.from("atendimentos").select("*").eq("id", id).maybeSingle(),
    supabase.from("clinicas").select("*").order("nome"),
    supabase.from("laudistas").select("*").order("nome"),
    carregarRegioesExtras(supabase),
  ]);
  if (!atendimento) notFound();
  const a = atendimento as Atendimento;

  return (
    <div className="space-y-4">
      <Link href="/atendimentos" className="inline-block text-sm text-turquesa hover:underline">← Voltar para atendimentos</Link>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-marinho">{a.animal_nome}</h1>
          <p className="text-sm text-slate-500">
            Atendimento de {dataBR(a.data)} · lançado em {dataBR(a.criado_em)}
            {a.atualizado_em !== a.criado_em && <> · alterado em {dataBR(a.atualizado_em)}</>}
          </p>
        </div>
        <form action={excluirAtendimento}>
          <input type="hidden" name="id" value={a.id} />
          <BotaoExcluir mensagem={`Excluir o atendimento de ${a.animal_nome}?`} />
        </form>
      </div>
      <FormularioAtendimento
        atendimento={a}
        clinicas={(clinicas ?? []) as Clinica[]}
        laudistas={(laudistas ?? []) as Laudista[]}
        config={config}
        regioesExtras={regioesExtras}
        hoje={hojeISO()}
      />
    </div>
  );
}
