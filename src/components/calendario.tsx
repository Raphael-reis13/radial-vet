"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const mm = (n: number) => String(n).padStart(2, "0");

/** Fecha o quadro ao clicar fora dele. */
function useFora(aberto: boolean, fechar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const aoClicar = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) fechar(); };
    const aoTecla = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    document.addEventListener("mousedown", aoClicar);
    document.addEventListener("keydown", aoTecla);
    return () => { document.removeEventListener("mousedown", aoClicar); document.removeEventListener("keydown", aoTecla); };
  }, [aberto, fechar]);
  return ref;
}

const SETA = "grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-marinho";
const QUADRO = "absolute left-0 top-full z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl";

/** Quadro de 12 meses com setas para trocar o ano. */
function QuadroMeses({ ano, mes, aoAno, aoEscolher }: { ano: number; mes: number | null; aoAno: (a: number) => void; aoEscolher: (m: number) => void }) {
  return (
    <>
      <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
        <button type="button" className={SETA} onClick={() => aoAno(ano - 1)} aria-label="Ano anterior">‹</button>
        <span className="text-sm font-bold text-marinho">{ano}</span>
        <button type="button" className={SETA} onClick={() => aoAno(ano + 1)} aria-label="Próximo ano">›</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MESES_CURTOS.map((n, i) => (
          <button key={n} type="button" onClick={() => aoEscolher(i + 1)}
            className={`rounded-lg py-2 text-sm font-semibold transition ${mes === i + 1 ? "bg-turquesa text-marinho" : "bg-slate-100 text-slate-700 hover:bg-turquesa/20"}`}>
            {n}
          </button>
        ))}
      </div>
    </>
  );
}

/**
 * Seletor de mês: ‹ Novembro 2026 › . Clicar no meio abre o quadro de meses com troca de ano.
 * - `auto`: troca o mês na hora, mudando o endereço da página (mantém os outros filtros).
 * - sem `auto`: serve para formulários; o valor vai no campo `nome` (AAAA-MM).
 */
export function SeletorMes({ valor, nome = "mes", auto = false, className = "" }: { valor: string; nome?: string; auto?: boolean; className?: string }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [v, setV] = useState(valor);
  const [aberto, setAberto] = useState(false);
  const [anoVista, setAnoVista] = useState(Number(valor.slice(0, 4)));
  const ref = useFora(aberto, () => setAberto(false));
  const [valorAnt, setValorAnt] = useState(valor);
  if (valor !== valorAnt) { setValorAnt(valor); setV(valor); }

  const [ano, mes] = v.split("-").map(Number);
  const mudar = (a: number, m: number) => {
    const novo = `${a}-${mm(m)}`;
    setV(novo);
    setAberto(false);
    if (auto) {
      const p = new URLSearchParams(params.toString());
      p.set(nome, novo);
      router.push(`${caminho}?${p.toString()}`);
    }
  };
  const vizinho = (d: number) => { const t = new Date(Date.UTC(ano, mes - 1 + d, 1)); mudar(t.getUTCFullYear(), t.getUTCMonth() + 1); };

  return (
    <div ref={ref} className={`relative inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white p-1 ${className}`}>
      {!auto && <input type="hidden" name={nome} value={v} />}
      <button type="button" className={SETA} onClick={() => vizinho(-1)} aria-label="Mês anterior">‹</button>
      <button type="button" onClick={() => { setAnoVista(ano); setAberto((a) => !a); }}
        className="min-w-36 rounded-lg px-2 py-1 text-sm font-bold text-marinho hover:bg-slate-100">
        {maiuscula(MESES[mes - 1])} {ano}
      </button>
      <button type="button" className={SETA} onClick={() => vizinho(1)} aria-label="Próximo mês">›</button>
      {aberto && (
        <div className={QUADRO}>
          <QuadroMeses ano={anoVista} mes={anoVista === ano ? mes : null} aoAno={setAnoVista} aoEscolher={(m) => mudar(anoVista, m)} />
        </div>
      )}
    </div>
  );
}

/**
 * Seletor de data: campo que abre um calendário de dias; clicar no mês/ano do topo abre o quadro de meses.
 * O valor vai no formulário como AAAA-MM-DD, no campo `nome`.
 */
export function SeletorData({ nome, valor = "", obrigatorio = false, className = "", aoMudar }: {
  nome: string; valor?: string; obrigatorio?: boolean; className?: string; aoMudar?: (iso: string) => void;
}) {
  const [v, setV] = useState(valor);
  const [aberto, setAberto] = useState(false);
  const [escolhendoMes, setEscolhendoMes] = useState(false);
  const hojeIso = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const base = v || hojeIso;
  const [vista, setVista] = useState({ a: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) });
  const fechar = () => { setAberto(false); setEscolhendoMes(false); };
  const ref = useFora(aberto, fechar);
  const [valorAnt, setValorAnt] = useState(valor);
  if (valor !== valorAnt) { setValorAnt(valor); setV(valor); }

  const escolher = (iso: string) => { setV(iso); aoMudar?.(iso); fechar(); };
  const primeiroDia = new Date(Date.UTC(vista.a, vista.m - 1, 1)).getUTCDay();
  const diasNoMes = new Date(Date.UTC(vista.a, vista.m, 0)).getUTCDate();
  const celulas = [...Array(primeiroDia).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)];
  const andar = (d: number) => { const t = new Date(Date.UTC(vista.a, vista.m - 1 + d, 1)); setVista({ a: t.getUTCFullYear(), m: t.getUTCMonth() + 1 }); };
  const texto = v ? v.split("-").reverse().join("/") : "";

  return (
    <div ref={ref} className={`relative ${className}`}>
      <input type="hidden" name={nome} value={v} />
      {/* campo invisível só para o navegador avisar "preencha este campo" quando obrigatório */}
      {obrigatorio && <input tabIndex={-1} aria-hidden required value={v} onChange={() => {}} className="pointer-events-none absolute inset-0 opacity-0" />}
      <button type="button" className="campo flex items-center justify-between text-left" onClick={() => { setVista({ a: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) }); setAberto((a) => !a); }}>
        <span className={texto ? "" : "text-slate-400"}>{texto || "dd/mm/aaaa"}</span>
        <span className="text-slate-400">📅</span>
      </button>
      {aberto && (
        <div className={QUADRO}>
          {escolhendoMes ? (
            <QuadroMeses ano={vista.a} mes={vista.m} aoAno={(a) => setVista((s) => ({ ...s, a }))} aoEscolher={(m) => { setVista((s) => ({ ...s, m })); setEscolhendoMes(false); }} />
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                <button type="button" className={SETA} onClick={() => andar(-1)} aria-label="Mês anterior">‹</button>
                <button type="button" onClick={() => setEscolhendoMes(true)} className="rounded-lg px-2 py-1 text-sm font-bold text-marinho hover:bg-slate-100">
                  {maiuscula(MESES[vista.m - 1])} {vista.a}
                </button>
                <button type="button" className={SETA} onClick={() => andar(1)} aria-label="Próximo mês">›</button>
              </div>
              <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">
                {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {celulas.map((dia, i) => {
                  if (dia === null) return <span key={i} />;
                  const iso = `${vista.a}-${mm(vista.m)}-${mm(dia)}`;
                  const sel = iso === v;
                  return (
                    <button key={i} type="button" onClick={() => escolher(iso)}
                      className={`h-8 rounded-lg text-sm transition ${sel ? "bg-turquesa font-bold text-marinho" : iso === hojeIso ? "font-bold text-turquesa hover:bg-turquesa/20" : "text-slate-700 hover:bg-slate-100"}`}>
                      {dia}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-xs">
                <button type="button" className="font-semibold text-marinho hover:underline" onClick={() => escolher(hojeIso)}>Hoje</button>
                {!obrigatorio && <button type="button" className="text-slate-500 hover:underline" onClick={() => escolher("")}>Limpar</button>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
