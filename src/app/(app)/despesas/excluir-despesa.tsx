"use client";

import { useState } from "react";
import { excluirDespesa } from "./acoes";

/** Excluir despesa. Se ela faz parte de uma série mensal, pergunta o que excluir. */
export function ExcluirDespesa({ id, emSerie }: { id: string; emSerie: boolean }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button type="button" className="btn-perigo" onClick={() => setAberto(true)}>Excluir</button>;
  return (
    <form action={excluirDespesa} className="mt-2 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-left text-sm">
      <input type="hidden" name="id" value={id} />
      {emSerie ? (
        <fieldset className="space-y-1">
          <legend className="font-semibold text-red-700">Excluir quais despesas?</legend>
          <label className="flex items-center gap-2"><input type="radio" name="escopo" value="este" defaultChecked className="accent-red-600" /> Somente esta</label>
          <label className="flex items-center gap-2"><input type="radio" name="escopo" value="proximos" className="accent-red-600" /> Esta e as próximas</label>
          <label className="flex items-center gap-2"><input type="radio" name="escopo" value="todas" className="accent-red-600" /> Todas da série (inclusive as anteriores)</label>
        </fieldset>
      ) : (
        <p className="font-semibold text-red-700">Excluir esta despesa?</p>
      )}
      <div className="flex gap-2">
        <button className="btn-perigo">Sim, excluir</button>
        <button type="button" className="btn-secundario" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}
