import Link from "next/link";
import { carregarConfig, exigirUsuario } from "@/lib/dados";
import { infoLogo } from "@/lib/marca";
import { supabaseConfigurado } from "@/lib/supabase/server";
import { Navegacao } from "./navegacao";
import { NovoAtendimentoGlobal, BotaoNovoAtendimento } from "./novo-atendimento";
import { ModalBotao } from "@/components/modal";
import { PerfilConteudo } from "./perfil/conteudo";
import { reiniciarDemo } from "./demo-acoes";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!supabaseConfigurado()) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <div className="card space-y-2">
          <h1 className="text-lg font-bold">Falta configurar o banco de dados</h1>
          <p className="text-sm text-slate-600">
            Crie o arquivo <code>.env.local</code> na pasta do projeto com as chaves do Supabase
            (veja o <code>README.md</code>, passo 2) e reinicie com <code>npm run dev</code>.
          </p>
        </div>
      </main>
    );
  }

  const { perfil, user } = await exigirUsuario();
  const [logo, config] = await Promise.all([infoLogo(), carregarConfig()]);
  const nomeEmpresa = config.empresa_nome || "Radial Vet";

  if (perfil && !perfil.ativo) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <div className="card">Seu usuário está desativado. Fale com o administrador.</div>
      </main>
    );
  }

  return (
    <div className="min-h-screen pb-20 md:pb-0 md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-marinho p-4 text-white md:flex">
        <Link href="/">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/marca/logo?v=${encodeURIComponent(logo.atualizadoEm)}`} alt={nomeEmpresa} className="mb-6 w-full" />
          ) : (
            <span className="mb-6 block text-xl font-bold leading-tight text-turquesa-claro">{nomeEmpresa}</span>
          )}
        </Link>
        <Navegacao />
        <div className="mt-auto space-y-3 text-sm">
          <BotaoNovoAtendimento className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-turquesa bg-turquesa/15 px-3 py-2.5 font-semibold text-turquesa-claro transition hover:bg-turquesa hover:text-marinho">
            <span className="text-lg leading-none">+</span> Novo atendimento
          </BotaoNovoAtendimento>
          <div className="border-t border-white/10 pt-3">
            <ModalBotao
              titulo="Meu perfil"
              classe="block w-full rounded-lg px-4 py-2 text-left hover:bg-white/10"
              rotulo={
                <>
                  <span className="block truncate font-semibold">{perfil?.nome || user.email}</span>
                  <span className="block text-xs text-white/50">{perfil?.papel === "admin" ? "Administrador" : "Funcionário"}</span>
                  <span className="mt-1 block text-[11px] text-turquesa-claro">Editar perfil</span>
                </>
              }
            >
              <PerfilConteudo user={user} perfil={perfil} />
            </ModalBotao>
            <form action="/sair" method="post" className="px-3 pt-1">
              <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-500/20 hover:text-red-200">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
                Sair
              </button>
            </form>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-10 flex items-center justify-between bg-marinho px-4 py-2 md:hidden">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/marca/logo?v=${encodeURIComponent(logo.atualizadoEm)}`} alt={nomeEmpresa} className="h-9" />
        ) : (
          <span className="font-bold text-turquesa-claro">{nomeEmpresa}</span>
        )}
        <div className="flex items-center gap-4 text-xs">
          <Link href="/perfil" className="text-white/80">{perfil?.nome?.split(" ")[0] ?? "Perfil"}</Link>
          <form action="/sair" method="post">
            <button className="text-turquesa-claro">Sair</button>
          </form>
        </div>
      </header>

      {user.anonimo && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-sm text-amber-900">
          <span><b>Modo demonstração.</b> Dados fictícios só seus: mexa à vontade, ninguém mais vê. Ficam guardados por até 7 dias.</span>
          <form action={reiniciarDemo}><button className="btn-secundario !py-1">↻ Reiniciar dados da demonstração</button></form>
        </div>
      )}

      <main className="mx-auto max-w-6xl p-4 md:p-8">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-marinho md:hidden">
        <Navegacao celular />
      </nav>
      <NovoAtendimentoGlobal />
    </div>
  );
}
