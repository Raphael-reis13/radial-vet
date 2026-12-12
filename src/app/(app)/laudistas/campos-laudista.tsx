"use client";

import { useState } from "react";
import type { Laudista } from "@/lib/dados";

/** Campos do cadastro de laudista: autônomo (CPF/CNPJ) ou vinculado a uma empresa. */
export function CamposLaudista({ laudista: l, valorPadrao }: { laudista?: Laudista; valorPadrao: number | string }) {
  const [autonomo, setAutonomo] = useState(l?.autonomo ?? false);
  return (
    <>
      <div className="sm:col-span-2"><label className="rotulo">Nome *</label><input name="nome" required className="campo" defaultValue={l?.nome ?? ""} /></div>
      <div><label className="rotulo">Valor por laudo (R$) *</label><input name="valor_laudo" type="number" step="0.01" min={0} required className="campo" defaultValue={l?.valor_laudo ?? valorPadrao} /></div>
      <div><label className="rotulo">Telefone</label><input name="telefone" className="campo" defaultValue={l?.telefone ?? ""} /></div>
      <div className="sm:col-span-2"><label className="rotulo">E-mail</label><input name="email" type="email" className="campo" defaultValue={l?.email ?? ""} /></div>
      <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
        <input type="checkbox" name="autonomo" checked={autonomo} onChange={(e) => setAutonomo(e.target.checked)} className="h-4 w-4 accent-turquesa" />
        Autônomo (trabalha por conta própria)
      </label>
      {autonomo ? (
        <div className="sm:col-span-2">
          <label className="rotulo">CPF ou CNPJ</label>
          <input name="documento" inputMode="numeric" className="campo" placeholder="Somente números ou com pontuação" defaultValue={l?.documento ?? ""} />
        </div>
      ) : (
        <div className="sm:col-span-2">
          <label className="rotulo">Empresa onde trabalha</label>
          <input name="empresa" className="campo" defaultValue={l?.empresa ?? ""} />
        </div>
      )}
    </>
  );
}
