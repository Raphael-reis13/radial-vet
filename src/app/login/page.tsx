"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { BotaoDemo } from "./botao-demo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setCarregando(true);
    const { error } = await criarClienteNavegador().auth.signInWithPassword({ email, password: senha });
    setCarregando(false);
    if (error) {
      setErro("E-mail ou senha incorretos.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-marinho p-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-8 text-center text-4xl font-bold text-turquesa-claro">Radial Vet</h1>
        <form onSubmit={entrar} className="space-y-4 rounded-2xl bg-white p-6 shadow-xl">
          <div>
            <label className="rotulo" htmlFor="email">E-mail</label>
            <input id="email" type="email" required autoComplete="email" className="campo"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="rotulo" htmlFor="senha">Senha</label>
            <input id="senha" type="password" required autoComplete="current-password" className="campo"
              value={senha} onChange={(e) => setSenha(e.target.value)} />
          </div>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          <button className="btn-primario w-full" disabled={carregando}>
            {carregando ? "Entrando..." : "Entrar"}
          </button>
          <p className="text-center text-xs text-slate-400">Acesso restrito à equipe Radial Vet.</p>
        </form>
        <BotaoDemo />
      </div>
    </main>
  );
}
