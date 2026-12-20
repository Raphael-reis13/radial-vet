"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Modal } from "@/components/modal";
import type { Clinica, Config, Laudista } from "@/lib/dados";
import { carregarDadosFormulario } from "./atendimentos/acoes";
import { FormularioAtendimento } from "./atendimentos/formulario";

const EVENTO = "abrir-novo-atendimento";

/**
 * Botão "Novo atendimento". No computador abre o formulário numa janela (sem sair da tela);
 * no celular (tela estreita) vai para a página de novo atendimento.
 */
export function BotaoNovoAtendimento({ className, children }: { className?: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (window.matchMedia("(min-width: 768px)").matches) window.dispatchEvent(new Event(EVENTO));
        else router.push("/atendimentos/novo");
      }}
    >
      {children}
    </button>
  );
}

type Dados = { config: Config; clinicas: Clinica[]; laudistas: Laudista[]; regioesExtras: string[]; contas: string[]; hoje: string };

/** Janela de novo atendimento + botão "+" flutuante (computador). Fica no layout, disponível em todas as telas. */
export function NovoAtendimentoGlobal() {
  const path = usePathname();
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [chave, setChave] = useState(0);
  const [salvos, setSalvos] = useState(0);

  const abrir = useCallback(() => {
    setAberto(true);
    setSalvos(0);
    setFalhou(false);
    setDados(null); // busca clínicas/laudistas atualizados toda vez que abre
    carregarDadosFormulario()
      .then((d) => setDados(d as unknown as Dados))
      .catch(() => setFalhou(true));
  }, []);

  useEffect(() => {
    window.addEventListener(EVENTO, abrir);
    return () => window.removeEventListener(EVENTO, abrir);
  }, [abrir]);

  return (
    <>
      {path !== "/atendimentos/novo" && (
        <button
          type="button"
          onClick={abrir}
          title="Novo atendimento"
          aria-label="Novo atendimento"
          className="group fixed right-6 bottom-6 z-30 hidden items-center gap-2 rounded-full bg-turquesa p-4 text-marinho shadow-lg shadow-marinho/30 transition hover:bg-turquesa-claro md:flex"
        >
          <span className="text-2xl leading-none font-bold">+</span>
          <span className="max-w-0 overflow-hidden text-sm font-semibold whitespace-nowrap transition-all duration-200 group-hover:max-w-40 group-hover:pr-1">
            Novo atendimento
          </span>
        </button>
      )}

      <Modal aberto={aberto} onFechar={() => setAberto(false)} titulo="Novo atendimento" largo fecharFora={false}>
        {salvos > 0 && (
          <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
            {salvos === 1 ? "Atendimento salvo." : `${salvos} atendimentos salvos.`} Pode lançar o próximo.
          </p>
        )}
        {falhou && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Não foi possível carregar o formulário. Feche e tente de novo.</p>}
        {!dados && !falhou && <p className="p-6 text-center text-sm text-slate-500">Carregando...</p>}
        {dados && (
          <FormularioAtendimento
            key={chave}
            emModal
            clinicas={dados.clinicas}
            laudistas={dados.laudistas}
            config={dados.config}
            regioesExtras={dados.regioesExtras}
            contas={dados.contas}
            hoje={dados.hoje}
            aoSalvar={(continuar) => {
              if (continuar) { setChave((k) => k + 1); setSalvos((n) => n + 1); }
              else setAberto(false);
            }}
            aoCancelar={() => setAberto(false)}
          />
        )}
      </Modal>
    </>
  );
}
