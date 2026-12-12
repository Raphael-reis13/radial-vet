import Link from "next/link";
import { brl } from "@/lib/precos";
import { buscarTudo } from "@/lib/paginacao";
import { carregarConfig, exigirUsuario, hojeISO, intervaloMes, type Laudista } from "@/lib/dados";
import { FormAcao } from "@/components/form-acao";
import { ModalBotao } from "@/components/modal";
import { CamposLaudista } from "./campos-laudista";
import { salvarLaudista } from "../cadastros-acoes";

export default async function Laudistas() {
  const { supabase } = await exigirUsuario();
  const { inicio, fim } = intervaloMes(hojeISO().slice(0, 7));
  const [config, { data }, doMes] = await Promise.all([
    carregarConfig(),
    supabase.from("laudistas").select("*").order("ativo", { ascending: false }).order("nome"),
    buscarTudo((de, ate) =>
      supabase.from("atendimentos").select("laudista_id, valor_laudo, laudo_status").gte("data", inicio).lte("data", fim).order("id").range(de, ate),
    ),
  ]);
  const laudistas = (data ?? []) as Laudista[];
  const resumo = (id: string) => {
    const l = doMes.filter((a) => a.laudista_id === id);
    return { qtd: l.length, pend: l.filter((a) => a.laudo_status === "pendente").length, total: l.reduce((s, a) => s + Number(a.valor_laudo), 0) };
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-marinho">Laudistas</h1>
        <ModalBotao rotulo="+ Novo laudista" titulo="Novo laudista" estreito>
          <FormAcao acao={salvarLaudista} botao="Cadastrar" className="grid gap-3 sm:grid-cols-2">
            <CamposLaudista valorPadrao={config.valor_laudo_padrao} />
          </FormAcao>
        </ModalBotao>
      </div>
      <p className="text-sm text-slate-500">
        O valor por laudo é gravado em cada atendimento. Mudar o valor aqui vale só para os próximos lançamentos.
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        {laudistas.map((l) => {
          const r = resumo(l.id);
          return (
            <Link key={l.id} href={`/laudistas/${l.id}`} className={`card block transition hover:border-turquesa ${l.ativo ? "" : "opacity-60"}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-marinho">{l.nome} {!l.ativo && <span className="text-xs font-normal">(inativo)</span>}</div>
                  <div className="text-xs text-slate-500">{brl(l.valor_laudo)} por laudo · {l.autonomo ? "Autônomo" : l.empresa || "Sem empresa informada"}</div>
                </div>
                <div className="text-right text-sm">
                  <div className="font-semibold">{brl(r.total)}</div>
                  <div className="text-xs text-slate-500">{r.qtd} laudos no mês · {r.pend} pendentes</div>
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-400">Ver resumo e editar →</div>
            </Link>
          );
        })}
      </div>

    </div>
  );
}
