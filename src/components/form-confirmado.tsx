"use client";

import { useActionState, useId, useState } from "react";
import { Modal } from "./modal";

type Estado = { erro?: string; ok?: string; vez?: number };

/**
 * Formulário que só envia depois de uma (ou duas) janelas de confirmação com aviso.
 * Com `palavra`, a última janela exige digitar a palavra (ex.: ZERAR) para liberar o botão.
 */
export function FormConfirmado({
  acao, children, className, botao, titulo, avisos, confirmar = "Sim, confirmar", perigo = false, palavra,
}: {
  acao: (estado: Estado, f: FormData) => Promise<Estado>;
  children: React.ReactNode;
  className?: string;
  botao: string;
  titulo: string;
  /** Um aviso por etapa de confirmação (1 ou 2 itens). */
  avisos: React.ReactNode[];
  confirmar?: string;
  perigo?: boolean;
  palavra?: string;
}) {
  const id = useId();
  const [etapa, setEtapa] = useState(0); // 0 = fechado, 1..n = janela aberta
  const [digitado, setDigitado] = useState("");
  const [estado, executar, pendente] = useActionState<Estado, FormData>(
    async (anterior: Estado, f: FormData) => {
      const resposta = await acao(anterior, f);
      setEtapa(0); // fecha as janelas quando o servidor responde (erro ou sucesso aparece no formulário)
      setDigitado("");
      return { ...resposta, vez: Date.now() };
    },
    {},
  );

  const ultima = etapa === avisos.length;
  const liberado = !ultima || !palavra || digitado.trim().toUpperCase() === palavra.toUpperCase();
  const classeBotao = perigo ? "btn-perigo" : "btn-primario";

  return (
    <>
      <form id={id} action={executar} className={className}>
        {children}
        {estado.erro && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700 sm:col-span-full">{estado.erro}</p>}
        {estado.ok && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700 sm:col-span-full">{estado.ok}</p>}
        <div className="sm:col-span-full">
          <button type="button" className={classeBotao} onClick={() => setEtapa(1)}>{botao}</button>
        </div>
      </form>

      <Modal aberto={etapa > 0} onFechar={() => !pendente && setEtapa(0)} titulo={etapa > 1 ? `${titulo} (última confirmação)` : titulo} estreito>
        <div className="space-y-4">
          <div className={`rounded-lg p-3 text-sm ${perigo ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}>{avisos[Math.max(0, etapa - 1)]}</div>
          {ultima && palavra && (
            <div>
              <label className="rotulo">Digite {palavra} para confirmar</label>
              <input form={id} name="confirmacao" value={digitado} onChange={(e) => setDigitado(e.target.value)} autoComplete="off" className="campo" />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {ultima ? (
              <button type="submit" form={id} className={classeBotao} disabled={!liberado || pendente}>
                {pendente ? "Aguarde..." : confirmar}
              </button>
            ) : (
              <button type="button" className={classeBotao} onClick={() => setEtapa(etapa + 1)}>Continuar</button>
            )}
            <button type="button" className="btn-secundario" onClick={() => setEtapa(0)} disabled={pendente}>Cancelar</button>
          </div>
        </div>
      </Modal>
    </>
  );
}
