"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

const FecharCtx = createContext<(() => void) | null>(null);
/** Dentro de um Modal, devolve a função que fecha a janela (ou null fora de um). */
export const useFecharModal = () => useContext(FecharCtx);

/** Janela sobre a tela (usa o <dialog> do navegador: foco fica preso dentro). */
export function Modal({
  aberto, onFechar, titulo, children, estreito = false, largo = false, fecharFora = true,
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  children: React.ReactNode;
  estreito?: boolean;
  largo?: boolean;
  /** Quando false, clicar fora (ou apertar Esc) não fecha a janela — só pelo botão X ou ação interna. */
  fecharFora?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Só fecha ao clicar no fundo se o clique COMEÇOU e TERMINOU no fundo. Selecionar/arrastar texto
  // dentro de um campo e soltar fora da janela gera um "click" no fundo e não deve fechar.
  const comecouNoFundo = useRef(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      className="modal"
      style={estreito ? { width: "min(28rem, calc(100vw - 1.5rem))" } : largo ? { width: "min(56rem, calc(100vw - 1.5rem))" } : undefined}
      onCancel={(e) => { if (!fecharFora) e.preventDefault(); }}
      onClose={onFechar}
      onMouseDown={(e) => { comecouNoFundo.current = fecharFora && e.target === ref.current; }}
      onClick={(e) => {
        if (fecharFora && e.target === ref.current && comecouNoFundo.current) onFechar();
        comecouNoFundo.current = false;
      }}
    >
      {aberto && (
        <FecharCtx.Provider value={onFechar}>
          <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
            <div className="flex items-center justify-between rounded-t-xl bg-marinho px-4 py-3 text-white">
              <h2 className="font-bold">{titulo}</h2>
              <button type="button" onClick={onFechar} aria-label="Fechar" className="rounded px-2 text-xl leading-none text-white/70 hover:text-white">×</button>
            </div>
            <div className="overflow-y-auto bg-white p-4">{children}</div>
          </div>
        </FecharCtx.Provider>
      )}
    </dialog>
  );
}

/** Botão que abre uma janela com o conteúdo dentro (para usar em páginas do servidor). */
export function ModalBotao({
  rotulo, titulo, children, classe = "btn-primario", estreito, fecharFora = true,
}: { rotulo: React.ReactNode; titulo: string; children: React.ReactNode; classe?: string; estreito?: boolean; fecharFora?: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>{rotulo}</button>
      <Modal aberto={aberto} onFechar={() => setAberto(false)} titulo={titulo} estreito={estreito} fecharFora={fecharFora}>{children}</Modal>
    </>
  );
}
