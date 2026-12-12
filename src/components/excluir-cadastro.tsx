"use client";

import { useActionState, useState } from "react";

type Estado = { erro?: string; ok?: string };

/** Botão de excluir cadastro (laudista, clínica) com confirmação e mensagem de erro clara. */
export function ExcluirCadastro({ acao, id, mensagem }: { acao: (e: Estado, f: FormData) => Promise<Estado>; id: string; mensagem: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [estado, executar, pendente] = useActionState<Estado, FormData>((anterior, f) => acao(anterior, f), {});
  return (
    <form action={executar} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {!confirmando ? (
        <button type="button" className="btn-perigo" onClick={() => setConfirmando(true)}>Excluir</button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-red-700">{mensagem}</span>
          <button className="btn-perigo" disabled={pendente}>{pendente ? "Excluindo..." : "Sim, excluir"}</button>
          <button type="button" className="btn-secundario" onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      )}
      {estado.erro && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{estado.erro}</p>}
    </form>
  );
}
