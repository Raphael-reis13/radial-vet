import type { SupabaseClient } from "@supabase/supabase-js";
import { STATUS_COBRANCA } from "./dados";
import { listaParam, soUuids } from "./filtros";
import { lerPeriodo, type Params } from "./periodo";

/** Filtros dos relatórios, lidos da URL. Todos se acumulam e cada um aceita vários valores. */
export function lerFiltrosRelatorio(p: Params) {
  const laudistaBruto = listaParam(p.laudista);
  return {
    periodo: lerPeriodo(p),
    clinicas: soUuids(listaParam(p.clinica)),
    laudistas: soUuids(laudistaBruto),
    semLaudista: laudistaBruto.includes("sem"),
    laudistaBruto,
    cobranca: listaParam(p.cobranca).filter((x) => x in STATUS_COBRANCA),
    exame: listaParam(p.exame).filter((x) => x === "raio_x" || x === "ecg"),
  };
}
export type FiltrosRelatorio = ReturnType<typeof lerFiltrosRelatorio>;

/** Consulta de atendimentos já filtrada e ordenada (termine com .range(...) ou use buscarTudo). */
export function consultaAtendimentos(supabase: SupabaseClient, f: FiltrosRelatorio, select: string) {
  let q = supabase.from("atendimentos").select(select).gte("data", f.periodo.de).lte("data", f.periodo.ate);
  if (f.clinicas.length) q = q.in("clinica_id", f.clinicas);
  if (f.laudistas.length && f.semLaudista) q = q.or(`laudista_id.is.null,laudista_id.in.(${f.laudistas.join(",")})`);
  else if (f.laudistas.length) q = q.in("laudista_id", f.laudistas);
  else if (f.semLaudista) q = q.is("laudista_id", null);
  if (f.cobranca.length) q = q.in("status_cobranca", f.cobranca);
  if (f.exame.length) q = q.in("tipo_exame", f.exame);
  return q.order("data").order("hora", { nullsFirst: true }).order("id");
}
