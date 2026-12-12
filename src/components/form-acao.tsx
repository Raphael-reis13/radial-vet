"use client";

import { useActionState, useEffect } from "react";
import { useFecharModal } from "./modal";

type Estado = { erro?: string; ok?: string; id?: string; vez?: number };

/** Formulário genérico que chama uma Server Action e mostra erro/sucesso. Dentro de um Modal, fecha ao salvar. */
export function FormAcao({
  acao, children, className, botao = "Salvar", resetar = false, aoSalvar,
}: {
  acao: (estado: Estado, f: FormData) => Promise<Estado>;
  children: React.ReactNode;
  className?: string;
  botao?: string;
  /** Limpa os campos depois de salvar com sucesso (ex.: formulário de "adicionar"). */
  resetar?: boolean;
  /** Chamado uma vez quando salva com sucesso (recebe a resposta da ação). */
  aoSalvar?: (estado: Estado) => void;
}) {
  const fechar = useFecharModal();
  const [estado, executar, pendente] = useActionState<Estado, FormData>(
    async (anterior: Estado, f: FormData) => ({ ...(await acao(anterior, f)), vez: Date.now() }),
    {},
  );
  useEffect(() => {
    if (estado.ok) {
      aoSalvar?.(estado);
      fechar?.();
    }
    // só reage a um novo resultado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.vez]);

  return (
    <form action={executar} className={className} key={resetar && estado.ok ? estado.vez : undefined}>
      {children}
      {estado.erro && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700 sm:col-span-full">{estado.erro}</p>}
      {estado.ok && !fechar && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700 sm:col-span-full">{estado.ok}</p>}
      <div className="sm:col-span-full">
        <button className="btn-primario" disabled={pendente}>{pendente ? "Salvando..." : botao}</button>
      </div>
    </form>
  );
}
