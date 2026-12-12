"use client";

import { useState } from "react";

export type Opcao = { valor: string; rotulo: string };

/**
 * Filtro de escolha múltipla (marque quantos quiser). Funciona dentro de um <form> comum:
 * cada item marcado vira um parâmetro repetido na URL (?clinica=a&clinica=b).
 */
export function FiltroMulti({
  nome, rotulo, opcoes, selecionados = [], todos = "Todos",
}: { nome: string; rotulo: string; opcoes: Opcao[]; selecionados?: string[]; todos?: string }) {
  const [marcados, setMarcados] = useState<string[]>(selecionados);
  const alternar = (v: string) => setMarcados((m) => (m.includes(v) ? m.filter((x) => x !== v) : [...m, v]));
  const resumo =
    marcados.length === 0 ? todos
    : marcados.length === 1 ? opcoes.find((o) => o.valor === marcados[0])?.rotulo ?? "1 selecionado"
    : `${marcados.length} selecionados`;

  return (
    <div className="relative">
      <label className="rotulo">{rotulo}</label>
      <details className="group">
        <summary className="campo flex cursor-pointer list-none items-center justify-between gap-2">
          <span className={`truncate ${marcados.length ? "font-semibold text-marinho" : "text-slate-500"}`}>{resumo}</span>
          <span className="text-xs text-slate-400 transition group-open:rotate-180">▾</span>
        </summary>
        <div className="absolute z-20 mt-1 max-h-64 w-full min-w-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {marcados.length > 0 && (
            <button type="button" onClick={() => setMarcados([])} className="w-full rounded px-2 py-1 text-left text-xs font-semibold text-turquesa hover:bg-slate-50">
              Limpar seleção
            </button>
          )}
          {opcoes.map((o) => (
            <label key={o.valor} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50">
              <input type="checkbox" name={nome} value={o.valor} checked={marcados.includes(o.valor)} onChange={() => alternar(o.valor)} className="h-4 w-4 accent-turquesa" />
              {o.rotulo}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
