import { exigirUsuario } from "@/lib/dados";
import { consultaAtendimentos, lerFiltrosRelatorio } from "@/lib/consulta-atendimentos";
import { gerarExcelMes } from "@/lib/excel";
import type { Fechamento, LinhaAtendimento } from "@/lib/fechamento";
import { buscarTudo } from "@/lib/paginacao";

export async function GET(req: Request) {
  const { supabase } = await exigirUsuario();
  const params = Object.fromEntries(
    [...new Set(new URL(req.url).searchParams.keys())].map((k) => [k, new URL(req.url).searchParams.getAll(k)]),
  );
  const f = lerFiltrosRelatorio(params);

  const [atendimentos, { data: fechs }, { data: clinicas }] = await Promise.all([
    buscarTudo((de, ate) => consultaAtendimentos(supabase, f, "*, clinicas(nome), laudistas(nome)").range(de, ate)),
    supabase.from("fechamentos").select("*").gte("mes", f.periodo.de.slice(0, 7)).lte("mes", f.periodo.ate.slice(0, 7)),
    supabase.from("clinicas").select("id, nome"),
  ]);
  const nomeClinica = new Map((clinicas ?? []).map((c) => [c.id, c.nome as string]));
  const fechamentos = ((fechs ?? []) as Fechamento[]).map((x) => ({ ...x, clinicaNome: nomeClinica.get(x.clinica_id) ?? "—" }));

  const xlsx = await gerarExcelMes({ periodo: f.periodo.rotulo, atendimentos: atendimentos as unknown as LinhaAtendimento[], fechamentos });
  const nome = `Radial Vet - Relatório - ${f.periodo.rotulo}`.replace(/[\\/:*?"<>|]/g, "-");
  return new Response(Buffer.from(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}.xlsx"; filename*=UTF-8''${encodeURIComponent(nome)}.xlsx`,
      "Cache-Control": "private, no-store",
    },
  });
}
