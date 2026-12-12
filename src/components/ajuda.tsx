"use client";

import { useEffect, useRef, useState } from "react";

/** Botão "?" que abre uma janelinha de explicação ao lado. */
export function Ajuda({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);
  return (
    <span ref={ref} className={`relative inline-block normal-case ${className}`}>
      <button type="button" aria-label={`Ajuda: ${titulo}`} onClick={() => setAberto((v) => !v)}
        className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-500 hover:border-turquesa hover:text-turquesa">?</button>
      {aberto && (
        <div className="absolute right-0 top-7 z-30 w-72 rounded-lg border border-slate-200 bg-white p-3 text-left text-xs font-normal tracking-normal text-slate-600 shadow-lg">
          <div className="mb-1 text-sm font-bold text-marinho">{titulo}</div>
          {children}
        </div>
      )}
    </span>
  );
}
