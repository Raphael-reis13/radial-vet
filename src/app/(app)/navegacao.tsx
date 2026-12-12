"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Modal, useFecharModal } from "@/components/modal";

type Item = { href: string; rotulo: string; curto: string; icone: string };

// "curto" é o nome que cabe na barra do celular
const PRINCIPAIS: Item[] = [
  { href: "/", rotulo: "Início", curto: "Início", icone: "◧" },
  { href: "/atendimentos", rotulo: "Atendimentos", curto: "Atend.", icone: "☰" },
  { href: "/atendimentos/novo", rotulo: "Novo atendimento", curto: "Novo", icone: "+" },
  { href: "/fechamentos", rotulo: "Fechamento", curto: "Fechar", icone: "✔" },
  { href: "/financeiro", rotulo: "Financeiro", curto: "Finanç.", icone: "$" },
];
const OUTROS: Item[] = [
  { href: "/despesas", rotulo: "Despesas", curto: "Despesas", icone: "−" },
  { href: "/relatorios", rotulo: "Relatórios", curto: "Relat.", icone: "▤" },
  { href: "/clinicas", rotulo: "Clínicas", curto: "Clínicas", icone: "⌂" },
  { href: "/laudistas", rotulo: "Laudistas", curto: "Laudos", icone: "✎" },
  { href: "/configuracoes", rotulo: "Ajustes", curto: "Ajustes", icone: "⚙" },
  { href: "/perfil", rotulo: "Meu perfil", curto: "Perfil", icone: "☺" },
];

function useAtivo() {
  const path = usePathname();
  return (href: string) =>
    href === "/" ? path === "/"
    : href === "/atendimentos" ? path === "/atendimentos" || /^\/atendimentos\/(?!novo)/.test(path)
    : path.startsWith(href);
}

function ListaMais() {
  const fechar = useFecharModal();
  const ativo = useAtivo();
  return (
    <ul className="grid grid-cols-2 gap-2">
      {OUTROS.map((i) => (
        <li key={i.href}>
          <Link href={i.href} onClick={() => fechar?.()}
            className={`flex items-center gap-3 rounded-lg border px-3 py-3 text-sm font-semibold ${ativo(i.href) ? "border-turquesa bg-turquesa/10 text-marinho" : "border-slate-200 text-slate-700"}`}>
            <span className="w-4 text-center">{i.icone}</span>{i.rotulo}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Navegacao({ celular = false }: { celular?: boolean }) {
  const ativo = useAtivo();
  const [mais, setMais] = useState(false);

  if (celular) {
    const classe = (a: boolean) => `flex w-full flex-col items-center py-2 text-[10px] ${a ? "text-turquesa-claro" : "text-white/60"}`;
    return (
      <>
        <ul className="grid grid-cols-6">
          {PRINCIPAIS.map((i) => (
            <li key={i.href}>
              <Link href={i.href} className={classe(ativo(i.href))}>
                <span className={`text-lg leading-none ${i.href === "/atendimentos/novo" ? "flex h-7 w-7 items-center justify-center rounded-full bg-turquesa text-marinho" : ""}`}>
                  {i.icone}
                </span>
                {i.curto}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setMais(true)} className={classe(OUTROS.some((i) => ativo(i.href)))}>
              <span className="text-lg leading-none">☰</span>
              Mais
            </button>
          </li>
        </ul>
        <Modal aberto={mais} onFechar={() => setMais(false)} titulo="Mais opções" estreito><ListaMais /></Modal>
      </>
    );
  }

  return (
    <ul className="space-y-1">
      {[...PRINCIPAIS, ...OUTROS].filter((i) => i.href !== "/perfil" && i.href !== "/atendimentos/novo").map((i) => (
        <li key={i.href}>
          <Link href={i.href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${ativo(i.href) ? "bg-turquesa text-marinho font-semibold" : "text-white/80 hover:bg-white/10"}`}>
            <span className="w-4 text-center">{i.icone}</span>
            {i.rotulo}
          </Link>
        </li>
      ))}
    </ul>
  );
}
