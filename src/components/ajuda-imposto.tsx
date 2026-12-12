import { Ajuda } from "./ajuda";
import type { ResultadoImposto } from "@/lib/imposto";
import { VIGENCIA } from "@/lib/imposto";
import { brl } from "@/lib/precos";

export function AjudaImposto({ r, modo, anexo, className }: { r: ResultadoImposto; modo: string; anexo: string; className?: string }) {
  return (
    <Ajuda titulo="Como o imposto é estimado" className={className}>
      {modo === "fixo" ? (
        <p>Usando uma alíquota fixa sobre o faturado. Para o Simples Nacional, mude em Ajustes.</p>
      ) : (
        <div className="space-y-1.5">
          <p>Simples Nacional, Anexo {anexo}. O DAS é calculado sobre o <b>faturamento do mês</b> (sem descontar repasses ou despesas), pela alíquota efetiva da faixa do faturamento dos últimos 12 meses.</p>
          <p>Faturamento 12 meses: <b>{brl(r.rbt12)}</b> · alíquota efetiva: <b>{r.aliquota.toFixed(2).replace(".", ",")}%</b></p>
          <p>DAS: <b>{brl(r.das)}</b> · INSS do pró-labore (11%): <b>{brl(r.inss)}</b></p>
          <p>Fator R: a folha precisa ser pelo menos 28% do faturamento dos 12 meses para ficar no Anexo III (pró-labore mínimo aproximado: <b>{brl(r.proLaboreMinimo)}</b>). Os encargos da folha também contam; confirme com o contador.</p>
          <p className="text-slate-400">É uma estimativa ({VIGENCIA}). A guia real do contador, lançada em Despesas, vale mais.</p>
        </div>
      )}
    </Ajuda>
  );
}
