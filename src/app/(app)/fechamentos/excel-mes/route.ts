import { exigirUsuario, intervaloMes } from "@/lib/dados";
import { gerarExcelMes } from "@/lib/excel";
import { mesValido, nomeMes, type Fechamento, type LinhaAtendimento } from "@/lib/fechamento";
import { buscarTudo } from "@/lib/paginacao";

export async function GET(req: Request) {
  const { supabase } = await exigirUsuario();
  const mes = new URL(req.url).searchParams.get("mes");
  if (!mesValido(mes)) return new Response("Mês inválido (use AAAA-MM)", { status: 400 });
  const { inicio, fim } = intervaloMes(mes);

  const [atendimentos, { data: fechs }, { data: clinicas }] = await Promise.all([
    buscarTudo((de, ate) =>
      supabase.from("atendimentos").select("*, clinicas(nome), laudistas(nome)")
        .gte("data", inicio).lte("data", fim).order("data").order("hora", { nullsFirst: true }).order("id").range(de, ate),
    ),
    supabase.from("fechamentos").select("*").eq("mes", mes),
    supabase.from("clinicas").select("id, nome"),
  ]);
  const nomeClinica = new Map((clinicas ?? []).map((c) => [c.id, c.nome as string]));
  const fechamentos = ((fechs ?? []) as Fechamento[]).map((f) => ({ ...f, clinicaNome: nomeClinica.get(f.clinica_id) ?? "—" }));

  const xlsx = await gerarExcelMes({ periodo: nomeMes(mes), atendimentos: atendimentos as unknown as LinhaAtendimento[], fechamentos });
  const nome = `Radial Vet - Atendimentos - ${mes}`;
  return new Response(Buffer.from(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}.xlsx"; filename*=UTF-8''${encodeURIComponent(nome)}.xlsx`,
      "Cache-Control": "private, no-store",
    },
  });
}
