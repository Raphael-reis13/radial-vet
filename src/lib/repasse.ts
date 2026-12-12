import { buscarTudo } from "./paginacao";
import { carregarConfig, dataBR, exigirUsuario, type Config } from "./dados";
import { nomeMes, type LinhaAtendimento } from "./fechamento";

export type LaudistaRepasse = {
  id: string; nome: string; empresa: string | null; autonomo: boolean; documento: string | null; telefone: string | null; email: string | null;
};

export type GrupoRepasse = {
  laudista: LaudistaRepasse;
  atendimentos: LinhaAtendimento[];
  total: number;
  pendentes: number;
};

export type DadosRepasse = { rotulo: string; config: Config; grupos: GrupoRepasse[]; semLaudista: number };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const periodoValido = (de: string | null, ate: string | null): de is string => !!de && !!ate && ISO.test(de) && ISO.test(ate) && de <= ate;

/** "2026-12-01" a "2026-12-31" vira "Dezembro de 2026"; qualquer outro intervalo vira "01/12/2026 a 15/12/2026". */
export function rotuloPeriodo(de: string, ate: string) {
  const ultimo = new Date(Date.UTC(Number(de.slice(0, 4)), Number(de.slice(5, 7)), 0)).getUTCDate();
  const mesInteiro = de.slice(0, 7) === ate.slice(0, 7) && de.endsWith("-01") && ate === `${de.slice(0, 7)}-${String(ultimo).padStart(2, "0")}`;
  return mesInteiro ? nomeMes(de.slice(0, 7)) : `${dataBR(de)} a ${dataBR(ate)}`;
}

/** Quanto cada laudista tem a receber no período (valor gravado em cada atendimento), com os laudos de cada um. */
export async function carregarRepasses(de: string, ate: string, laudistaId?: string | null): Promise<DadosRepasse> {
  const { supabase } = await exigirUsuario();
  const [config, atendimentos, { data: laudistas }] = await Promise.all([
    carregarConfig(),
    buscarTudo((a, b) => {
      let q = supabase.from("atendimentos").select("*, clinicas(nome), laudistas(nome)").gte("data", de).lte("data", ate);
      if (laudistaId) q = q.eq("laudista_id", laudistaId);
      return q.order("data").order("hora", { nullsFirst: true }).order("id").range(a, b);
    }),
    supabase.from("laudistas").select("id, nome, empresa, autonomo, documento, telefone, email").order("nome"),
  ]);
  const lista = atendimentos as unknown as LinhaAtendimento[];
  const porId = new Map(((laudistas ?? []) as LaudistaRepasse[]).map((l) => [l.id, l]));
  const grupos = new Map<string, GrupoRepasse>();
  let semLaudista = 0;
  for (const a of lista) {
    const l = a.laudista_id ? porId.get(a.laudista_id) : null;
    if (!l) { semLaudista++; continue; }
    const g = grupos.get(l.id) ?? { laudista: l, atendimentos: [], total: 0, pendentes: 0 };
    g.atendimentos.push(a);
    g.total += Number(a.valor_laudo);
    if (a.laudo_status === "pendente") g.pendentes++;
    grupos.set(l.id, g);
  }
  return {
    rotulo: rotuloPeriodo(de, ate),
    config,
    grupos: [...grupos.values()].sort((x, y) => x.laudista.nome.localeCompare(y.laudista.nome, "pt-BR")),
    semLaudista,
  };
}

export const nomeArquivoRepasse = (quem: string, de: string, ate: string) =>
  `Radial Vet - Repasse ${quem} - ${de.slice(0, 7)}${de.slice(0, 7) === ate.slice(0, 7) ? "" : ` a ${ate.slice(0, 7)}`}`.replace(/[^\p{L}\p{N} ._-]/gu, "").trim();
