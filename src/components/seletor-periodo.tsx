import { SeletorData, SeletorMes } from "@/components/calendario";
import type { Periodo } from "@/lib/periodo";

// Cada opção fica numa caixa com contorno; a escolhida ganha destaque turquesa.
const CAIXA = "flex items-center gap-2 rounded-lg border-2 border-slate-200 p-3 text-sm font-semibold transition has-[:checked]:border-turquesa has-[:checked]:bg-turquesa/10";

/** Campos de período (mês / ano / intervalo) para usar dentro de um <form method="get">. */
export function SeletorPeriodo({ p }: { p: Periodo }) {
  return (
    <fieldset className="space-y-2">
      <legend className="rotulo">Período</legend>
      <div className="grid gap-2 md:grid-cols-3">
        <label className={CAIXA}>
          <input type="radio" name="tipo" value="mes" defaultChecked={p.tipo === "mes"} className="accent-turquesa" /> Mês
          <SeletorMes valor={p.mes} />
        </label>
        <label className={CAIXA}>
          <input type="radio" name="tipo" value="ano" defaultChecked={p.tipo === "ano"} className="accent-turquesa" /> Ano
          <input type="number" name="ano" min={2000} max={2100} defaultValue={p.ano} className="campo w-24" />
        </label>
        <label className={CAIXA + " flex-wrap"}>
          <input type="radio" name="tipo" value="intervalo" defaultChecked={p.tipo === "intervalo"} className="accent-turquesa" /> De
          <SeletorData nome="de" valor={p.intervaloDe} obrigatorio className="w-40" />
          até
          <SeletorData nome="ate" valor={p.intervaloAte} obrigatorio className="w-40" />
        </label>
      </div>
    </fieldset>
  );
}
