"use client";

import { useState } from "react";
import { SeletorData } from "@/components/calendario";
import { CATEGORIAS_DESPESA, type Despesa } from "@/lib/despesas";

const NOVA = "__nova__";

/** Campos do formulário de despesa: categoria com "criar nova", repetição e escopo da edição. */
export function CamposDespesa({ despesa: d, hoje, extras }: { despesa?: Despesa; hoje: string; extras: string[] }) {
  const lista = [...new Set([...CATEGORIAS_DESPESA.slice(0, -1), ...extras, ...(d && !CATEGORIAS_DESPESA.includes(d.categoria) ? [d.categoria] : []), "Outros"])];
  const [categoria, setCategoria] = useState(d?.categoria ?? CATEGORIAS_DESPESA[0]);
  const emSerie = Boolean(d?.serie_id);

  return (
    <>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div><label className="rotulo">Data *</label><SeletorData nome="data" obrigatorio valor={d?.data ?? hoje} /></div>
      <div><label className="rotulo">Valor (R$) *</label><input name="valor" type="number" step="0.01" min={0} required className="campo" defaultValue={d?.valor ?? ""} /></div>
      <div>
        <label className="rotulo">Categoria</label>
        <select name="categoria" className="campo" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          {lista.map((c) => <option key={c} value={c}>{c}</option>)}
          <option value={NOVA}>＋ Nova categoria…</option>
        </select>
        {categoria === NOVA && <input name="categoria_nova" required autoFocus className="campo mt-2" placeholder="Nome da nova categoria" />}
      </div>
      <div><label className="rotulo">Descrição *</label><input name="descricao" required className="campo" placeholder="ex.: Parcela do aparelho de raio-x" defaultValue={d?.descricao ?? ""} /></div>
      <div className="sm:col-span-2"><label className="rotulo">Observações</label><input name="observacoes" className="campo" defaultValue={d?.observacoes ?? ""} /></div>

      {!d && (
        <div className="sm:col-span-2">
          <label className="rotulo">Repetir pelos próximos meses (opcional)</label>
          <input name="repetir_meses" type="number" min={0} max={60} step={1} className="campo" placeholder="0 = só este mês. Ex.: 11 = lança também nos 11 meses seguintes" />
          <p className="mt-1 text-xs text-slate-500">As despesas repetidas ficam ligadas: depois você pode editar ou excluir só uma, ou esta e as próximas.</p>
        </div>
      )}

      {emSerie && (
        <fieldset className="space-y-1 rounded-lg border border-slate-200 p-3 text-sm sm:col-span-2">
          <legend className="px-1 text-xs font-semibold text-slate-500">Esta despesa se repete todo mês. Aplicar a mudança em:</legend>
          <label className="flex items-center gap-2"><input type="radio" name="escopo" value="este" defaultChecked className="accent-turquesa" /> Somente esta</label>
          <label className="flex items-center gap-2"><input type="radio" name="escopo" value="proximos" className="accent-turquesa" /> Esta e as próximas</label>
        </fieldset>
      )}
    </>
  );
}
