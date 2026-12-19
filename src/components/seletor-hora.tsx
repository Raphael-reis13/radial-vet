"use client";

import { useEffect, useRef, useState } from "react";

const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTOS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const PADRAO = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Normaliza texto digitado (ex.: "9:5" -> "09:05", "1430" -> "14:30", "8" -> "08:00"). Devolve "" se inválido. */
function normalizarHora(bruto: string): string {
  const s = bruto.trim();
  if (!s) return "";
  const comDoisPontos = /^(\d{1,2}):(\d{1,2})$/.exec(s);
  if (comDoisPontos) {
    const h = Number(comDoisPontos[1]);
    const m = Number(comDoisPontos[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    return "";
  }
  const soDigitos = s.replace(/\D/g, "");
  if (soDigitos.length >= 1 && soDigitos.length <= 2) {
    const h = Number(soDigitos);
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, "0")}:00`;
    return "";
  }
  if (soDigitos.length === 4) {
    const h = Number(soDigitos.slice(0, 2));
    const m = Number(soDigitos.slice(2, 4));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  return "";
}

function horaAgoraSP(): string {
  return new Date().toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * Seletor de horário (HH:MM): aceita digitação direta ou escolha em duas colunas (hora e minuto)
 * com mini barra de rolagem sempre visível, fácil de arrastar no notebook.
 */
export function SeletorHora({ nome = "hora", valor = "", className = "" }: { nome?: string; valor?: string; className?: string }) {
  const inicial = PADRAO.test(valor) ? valor : "";
  const [texto, setTexto] = useState(inicial);
  const [aberto, setAberto] = useState(false);
  const [valorAnt, setValorAnt] = useState(valor);
  if (valor !== valorAnt) {
    setValorAnt(valor);
    setTexto(PADRAO.test(valor) ? valor : "");
  }

  const ref = useRef<HTMLDivElement>(null);
  const listaHorasRef = useRef<HTMLDivElement>(null);
  const listaMinutosRef = useRef<HTMLDivElement>(null);

  // Fecha ao clicar fora ou apertar Esc (sem propagar o Esc para janelas pai)
  useEffect(() => {
    if (!aberto) return;
    const aoClicar = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    };
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setAberto(false);
      }
    };
    document.addEventListener("mousedown", aoClicar);
    document.addEventListener("keydown", aoTecla, true);
    return () => {
      document.removeEventListener("mousedown", aoClicar);
      document.removeEventListener("keydown", aoTecla, true);
    };
  }, [aberto]);

  const valida = PADRAO.test(texto) ? texto : "";
  const horaSel = valida ? valida.slice(0, 2) : "";
  const minSel = valida ? valida.slice(3, 5) : "";

  // Ao abrir, centraliza a hora/minuto selecionados nas colunas sem rolar a janela externa
  useEffect(() => {
    if (!aberto) return;
    const centralizar = (container: HTMLDivElement | null) => {
      const btn = container?.querySelector<HTMLButtonElement>('[data-sel="1"]');
      if (container && btn) container.scrollTop = btn.offsetTop - container.clientHeight / 2 + btn.clientHeight / 2;
    };
    centralizar(listaHorasRef.current);
    centralizar(listaMinutosRef.current);
  }, [aberto]);

  const aoDigitar = (novo: string) => {
    const limpo = novo.replace(/[^\d:]/g, "");
    if (limpo.length < texto.length) {
      setTexto(limpo);
      return;
    }
    if (!limpo.includes(":") && limpo.length >= 3) {
      setTexto(`${limpo.slice(0, 2)}:${limpo.slice(2, 4)}`);
      return;
    }
    setTexto(limpo.slice(0, 5));
  };

  const escolherHora = (h: string) => {
    setTexto(`${h}:${minSel || "00"}`);
  };

  const escolherMinuto = (m: string) => {
    const h = horaSel || horaAgoraSP().slice(0, 2);
    setTexto(`${h}:${m}`);
  };

  const valorEnvio = valida || normalizarHora(texto);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <input type="hidden" name={nome} value={valorEnvio} />
      <input
        type="text"
        inputMode="numeric"
        placeholder="--:--"
        maxLength={5}
        value={texto}
        onChange={(e) => aoDigitar(e.target.value)}
        onBlur={() => setTexto((atual) => (atual.trim() === "" ? "" : normalizarHora(atual)))}
        className="campo pr-10"
        aria-label="Horário"
      />
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-label="Escolher horário"
        aria-expanded={aberto}
        title="Escolher horário"
        className="absolute top-1/2 right-1.5 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-marinho"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
        </svg>
      </button>

      {aberto && (
        <div className="absolute top-full left-0 z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-1.5 grid grid-cols-2 gap-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <span>Hora</span>
            <span>Min</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div ref={listaHorasRef} className="barra-hora relative max-h-52 space-y-0.5 rounded-lg bg-slate-50/70 p-1">
              {HORAS.map((h) => (
                <button
                  key={h}
                  type="button"
                  data-sel={h === horaSel ? "1" : undefined}
                  onClick={() => escolherHora(h)}
                  className={`h-8 w-full rounded-lg text-sm transition ${
                    h === horaSel ? "bg-turquesa font-bold text-marinho" : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
            <div ref={listaMinutosRef} className="barra-hora relative max-h-52 space-y-0.5 rounded-lg bg-slate-50/70 p-1">
              {MINUTOS.map((m) => (
                <button
                  key={m}
                  type="button"
                  data-sel={m === minSel ? "1" : undefined}
                  onClick={() => escolherMinuto(m)}
                  className={`h-8 w-full rounded-lg text-sm transition ${
                    m === minSel ? "bg-turquesa font-bold text-marinho" : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
            <button
              type="button"
              className="font-semibold text-marinho hover:underline"
              onClick={() => {
                setTexto(horaAgoraSP());
                setAberto(false);
              }}
            >
              Agora
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="text-slate-500 hover:underline"
                onClick={() => {
                  setTexto("");
                  setAberto(false);
                }}
              >
                Limpar
              </button>
              <button
                type="button"
                className="rounded-md bg-marinho px-2.5 py-1 font-semibold text-white transition hover:bg-marinho-2"
                onClick={() => setAberto(false)}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
