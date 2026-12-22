"use client";

import { useState } from "react";
import { SeletorData } from "@/components/calendario";
import { CATEGORIAS_DESPESA, type Despesa } from "@/lib/despesas";

const NOVA = "__nova__";

/** Asterisco: vermelho enquanto o campo está vazio, cinza quando preenchido. */
function Ast({ ok }: { ok: boolean }) {
  return <span className={ok ? "text-slate-400" : "text-red-500"}> *</span>;
}

/** Campos do formulário de despesa: categoria com "criar nova", repetição, pago e escopo da edição. */
export function CamposDespesa({ despesa: d, hoje, extras }: { despesa?: Despesa; hoje: string; extras: string[] }) {
  const lista = [...new Set([...CATEGORIAS_DESPESA.slice(0, -1), ...extras, ...(d && !CATEGORIAS_DESPESA.includes(d.categoria) ? [d.categoria] : []), "Outros"])];
  const [data, setData] = useState(d?.data ?? hoje);
  const [valor, setValor] = useState(d?.valor !== undefined ? String(d.valor) : "");
  const [descricao, setDescricao] = useState(d?.descricao ?? "");
  const [categoria, setCategoria] = useState(d?.categoria ?? CATEGORIAS_DESPESA[0]);
  const [novaCat, setNovaCat] = useState("");
  const [repetir, setRepetir] = useState("");
  const emSerie = Boolean(d?.serie_id);

  return (
    <>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div>
        <label className="rotulo">Data<Ast ok={data.trim() !== ""} /></label>
        <SeletorData nome="data" obrigatorio valor={data} aoMudar={setData} />
      </div>
      <div>
        <label className="rotulo">Valor (R$)<Ast ok={valor.trim() !== ""} /></label>
        <input name="valor" type="number" step="0.01" min={0} required className="campo" value={valor} onChange={(e) => setValor(e.target.value)} />
      </div>
      <div>
        <label className="rotulo">Categoria</label>
        <select name="categoria" className="campo" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          {lista.map((c) => <option key={c} value={c}>{c}</option>)}
          <option value={NOVA}>＋ Nova categoria…</option>
        </select>
        {categoria === NOVA && (
          <div className="mt-2">
            <label className="rotulo">Nome da nova categoria<Ast ok={novaCat.trim() !== ""} /></label>
            <input name="categoria_nova" required autoFocus className="campo" placeholder="Ex.: Contabilidade" value={novaCat} onChange={(e) => setNovaCat(e.target.value)} />
          </div>
        )}
      </div>
      <div>
        <label className="rotulo">Descrição<Ast ok={descricao.trim() !== ""} /></label>
        <input name="descricao" required className="campo" placeholder="ex.: Parcela do aparelho de raio-x" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </div>
      <div className="sm:col-span-2"><label className="rotulo">Observações</label><input name="observacoes" className="campo" defaultValue={d?.observacoes ?? ""} /></div>

      {!d && (
        <div className="sm:col-span-2">
          <label className="rotulo">Repetir pelos próximos meses (opcional)</label>
          <input name="repetir_meses" type="number" min={0} max={60} step={1} className="campo" value={repetir} onChange={(e) => setRepetir(e.target.value)}
            placeholder="0 = só este mês. Ex.: 11 = lança também nos 11 meses seguintes" />
          <p className="mt-1 text-xs text-slate-500">As despesas repetidas ficam ligadas: depois você pode editar ou excluir só uma, ou esta e as próximas.</p>
        </div>
      )}

      <div className="sm:col-span-2">
        <label className="flex items-center gap-2 text-sm font-semibold text-marinho">
          <input type="checkbox" name="pago" defaultChecked={d?.pago ?? false} className="h-5 w-5 accent-turquesa" />
          Marcar como paga
        </label>
        {!d && Number(repetir) > 0 && (
          <p className="mt-1 text-xs text-slate-500">Se marcado, apenas a 1ª parcela (deste mês) entra como paga; as próximas ficam a pagar.</p>
        )}
      </div>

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
