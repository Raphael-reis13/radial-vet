"use client";

import { useRouter } from "next/navigation";

/** Linha de tabela que abre o link ao clicar em qualquer parte (menos em botões, links e campos). */
export function LinhaClicavel({ href, className = "", children }: { href?: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <tr
      className={`${href ? "cursor-pointer" : ""} ${className}`}
      onClick={(e) => {
        if (!href) return;
        if ((e.target as HTMLElement).closest("a,button,input,select,textarea,label,form,dialog")) return;
        router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
