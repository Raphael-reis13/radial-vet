"use client";

import { useState } from "react";

/** Botão de ação em lote com confirmação em duas etapas. Vai dentro de um <form action={...}>. */
export function BotaoConfirmar({ rotulo, mensagem, classe = "btn-primario !px-3 !py-1" }: { rotulo: string; mensagem: string; classe?: string }) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando)
    return (
      <button type="button" className={classe} onClick={() => setConfirmando(true)}>
        {rotulo}
      </button>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-slate-700">{mensagem}</span>
      <button className="btn-primario !px-3 !py-1">Sim</button>
      <button type="button" className="btn-secundario !px-3 !py-1" onClick={() => setConfirmando(false)}>Não</button>
    </span>
  );
}
