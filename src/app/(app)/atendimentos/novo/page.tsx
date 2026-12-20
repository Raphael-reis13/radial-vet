import { carregarConfig, exigirUsuario, hojeISO, type Clinica, type Laudista } from "@/lib/dados";
import { FormularioAtendimento } from "../formulario";
import { carregarRegioesExtras } from "@/lib/regioes";
import { contasUsadas } from "@/lib/contas";

export default async function NovoAtendimento({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const { supabase } = await exigirUsuario();
  const [{ salvo }, config, { data: clinicas }, { data: laudistas }, regioesExtras, contas] = await Promise.all([
    searchParams,
    carregarConfig(),
    supabase.from("clinicas").select("*").eq("ativo", true).order("nome"),
    supabase.from("laudistas").select("*").eq("ativo", true).order("nome"),
    carregarRegioesExtras(supabase),
    contasUsadas(supabase),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-marinho">Novo atendimento</h1>
      {salvo && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">Atendimento salvo. Pode lançar o próximo.</p>}
      <FormularioAtendimento
        key={salvo ?? "novo"}
        clinicas={(clinicas ?? []) as Clinica[]}
        laudistas={(laudistas ?? []) as Laudista[]}
        config={config}
        regioesExtras={regioesExtras}
        contas={contas}
        hoje={hojeISO()}
      />
    </div>
  );
}
