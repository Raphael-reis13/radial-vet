import { exigirUsuario } from "@/lib/dados";
import { desvincularTelegram, gerarCodigoTelegram } from "./acoes";

const ICONE = (
  <svg viewBox="0 0 24 24" className="h-5 w-5 text-turquesa" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7z" />
  </svg>
);

/** Cartão "Automação Telegram": mostra se o perfil está vinculado e permite vincular/desvincular. */
export async function CartaoTelegram() {
  const { supabase, user } = await exigirUsuario();
  if (user.anonimo) return null; // visitante da demonstração não tem bot

  const [vinc, cod] = await Promise.all([
    supabase.from("telegram_vinculos").select("id, username, nome").eq("usuario_id", user.id).order("criado_em"),
    supabase.from("telegram_codigos").select("codigo, expira_em").eq("usuario_id", user.id)
      .gt("expira_em", new Date().toISOString()).order("criado_em", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const semTabela = !!vinc.error;
  const vinculos = (vinc.data ?? []) as { id: string; username: string | null; nome: string | null }[];
  const vinculado = vinculos.length > 0;
  const codigo = cod.data as { codigo: string; expira_em: string } | null;
  const bot = (process.env.TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, "");
  const ate = codigo ? new Date(codigo.expira_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "";

  return (
    <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5">{ICONE}</span>
          <div>
            <h2 className="font-bold text-marinho">Automação Telegram (Bot IA)</h2>
            <p className="text-sm text-slate-500">Lance atendimentos por texto ou áudio direto no Telegram, com confirmação antes de gravar.</p>
          </div>
        </div>
        {!semTabela && (
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${vinculado ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
            {vinculado ? (vinculos.length === 1 ? "1 Telegram vinculado" : `${vinculos.length} Telegrams vinculados`) : "Não vinculado"}
          </span>
        )}
      </div>

      {semTabela && (
        <p className="mt-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
          Falta rodar a migração <b>013_telegram.sql</b> no Supabase para ligar este recurso.
        </p>
      )}

      {!semTabela && vinculado && (
        <ul className="mt-4 divide-y divide-slate-100">
          {vinculos.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <p className="text-sm">
                Telegram vinculado: <b className="text-marinho">{v.username ? `@${v.username}` : v.nome ?? "Telegram"}</b>
                {v.username && v.nome ? <span className="text-slate-400"> · {v.nome}</span> : null}
              </p>
              <form action={desvincularTelegram}>
                <input type="hidden" name="id" value={v.id} />
                <button className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50">Desvincular</button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {!semTabela && vinculos.length < 5 && (
        <div className="mt-4 space-y-3">
          {codigo ? (
            <div className="rounded-lg border border-turquesa/40 bg-turquesa/5 p-3">
              <p className="text-sm text-slate-600">
                Mande este código para o bot{bot ? <> <b>@{bot}</b></> : ""} no Telegram (vale até {ate}):
              </p>
              <p className="my-2 select-all font-mono text-2xl font-bold tracking-widest text-marinho">{codigo.codigo}</p>
              {bot ? (
                <a href={`https://t.me/${bot}?start=${codigo.codigo}`} target="_blank" rel="noreferrer" className="btn-primario inline-block">Abrir no Telegram</a>
              ) : (
                <p className="text-xs text-slate-500">Abra o bot no Telegram e envie o código acima.</p>
              )}
            </div>
          ) : null}
          {vinculado && !codigo && (
            <p className="text-xs text-slate-500">
              Para a outra pessoa usar o próprio celular neste mesmo perfil: gere o código, ela abre o bot no Telegram dela e envia o código. Até 5 Telegrams por perfil; os lançamentos saem no nome deste perfil.
            </p>
          )}
          <form action={gerarCodigoTelegram}>
            <button className="btn-secundario">{codigo ? "Gerar outro código" : vinculado ? "Adicionar outro Telegram (gerar código)" : "Gerar código de vínculo"}</button>
          </form>
        </div>
      )}
    </section>
  );
}
