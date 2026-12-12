"use client";

import { useActionState } from "react";
import { entrarNaDemo, type EstadoDemo } from "./demo-acoes";

/** "Explorar demonstração": cada visitante recebe a própria cópia de dados fictícios. */
export function BotaoDemo() {
  const [estado, entrar, pendente] = useActionState<EstadoDemo, FormData>(entrarNaDemo, {});
  return (
    <form action={entrar} className="mt-4 space-y-2 rounded-2xl border border-turquesa/40 bg-white/5 p-4 text-center">
      <p className="text-sm text-white/80">Quer só conhecer o sistema? Entre com dados fictícios, só seus.</p>
      <button className="btn-secundario w-full" disabled={pendente}>{pendente ? "Preparando a demonstração..." : "Explorar demonstração"}</button>
      {estado.erro && <p className="rounded-lg bg-red-50 p-2 text-left text-xs text-red-700">{estado.erro}</p>}
    </form>
  );
}
