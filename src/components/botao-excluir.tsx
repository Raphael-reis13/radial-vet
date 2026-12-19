"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

/** Botão de excluir com confirmação em duas etapas (sem janela de alerta do navegador). */
export function BotaoExcluir({ mensagem, rotulo = "Excluir" }: { mensagem: string; rotulo?: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const { pending } = useFormStatus();
  if (!confirmando)
    return (
      <button type="button" className="btn-perigo" onClick={() => setConfirmando(true)}>
        {rotulo}
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-red-700">{mensagem}</span>
      <button className="btn-perigo" disabled={pending}>{pending ? "Excluindo..." : "Sim, excluir"}</button>
      <button type="button" className="btn-secundario" disabled={pending} onClick={() => setConfirmando(false)}>
        Cancelar
      </button>
    </div>
  );
}
