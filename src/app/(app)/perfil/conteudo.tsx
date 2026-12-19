import { FormAcao } from "@/components/form-acao";
import { FormConfirmado } from "@/components/form-confirmado";
import { salvarPerfil } from "../cadastros-acoes";
import { trocarEmail, trocarSenha, zerarDados } from "./acoes";
import { CartaoTelegram } from "./telegram";

/** Conteúdo do perfil: usado na janela do menu lateral e na página /perfil. */
export function PerfilConteudo({ user, perfil }: { user: { id: string; email: string }; perfil: { nome: string; papel: string } | null }) {
  const admin = perfil?.papel === "admin";
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500">{user.email} · {admin ? "Administrador" : "Funcionário"}</p>

      <section className="card">
        <h2 className="mb-3 font-bold text-marinho">Nome</h2>
        <FormAcao acao={salvarPerfil} className="flex flex-wrap items-end gap-3">
          <div className="min-w-60 flex-1"><label className="rotulo">Nome</label><input name="nome" spellCheck={false} className="campo" defaultValue={perfil?.nome ?? ""} /></div>
        </FormAcao>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">Trocar e-mail</h2>
        <p className="mb-3 text-sm text-slate-500">Pedimos sua senha atual, e o novo endereço precisa ser confirmado por um link enviado a ele.</p>
        <FormConfirmado acao={trocarEmail} botao="Trocar e-mail" titulo="Confirmar troca de e-mail" confirmar="Sim, trocar e-mail"
          avisos={[<>Você vai pedir a troca do e-mail de acesso. Enviaremos um link para o <b>novo</b> endereço; se ele estiver errado ou você não tiver acesso a ele, <b>poderá perder o acesso à conta</b>. Confira antes de continuar.</>]}
          className="grid gap-3 sm:grid-cols-2">
          <div><label className="rotulo">Novo e-mail</label><input name="novo_email" type="email" required autoComplete="off" className="campo" /></div>
          <div><label className="rotulo">Senha atual</label><input name="senha_atual" type="password" required autoComplete="current-password" className="campo" /></div>
        </FormConfirmado>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">Trocar senha</h2>
        <p className="mb-3 text-sm text-slate-500">Mínimo de 8 caracteres.</p>
        <FormConfirmado acao={trocarSenha} botao="Trocar senha" titulo="Confirmar troca de senha" confirmar="Sim, trocar senha"
          avisos={[<>Sua senha será alterada agora. Anote a nova senha em um lugar seguro: a antiga deixa de funcionar imediatamente.</>]}
          className="grid gap-3 sm:grid-cols-3">
          <div><label className="rotulo">Senha atual</label><input name="senha_atual" type="password" required autoComplete="current-password" className="campo" /></div>
          <div><label className="rotulo">Nova senha</label><input name="nova_senha" type="password" required minLength={8} autoComplete="new-password" className="campo" /></div>
          <div><label className="rotulo">Repetir nova senha</label><input name="repetir_senha" type="password" required minLength={8} autoComplete="new-password" className="campo" /></div>
        </FormConfirmado>
      </section>

      <CartaoTelegram />

      {admin && (
        <section className="card border-red-200">
          <h2 className="mb-1 font-bold text-red-700">Zerar os dados do sistema</h2>
          <p className="mb-3 text-sm text-slate-500">
            Apaga todos os atendimentos, fechamentos e despesas para começar do zero. Os usuários e os valores de Ajustes continuam. Não tem como desfazer.
          </p>
          <FormConfirmado acao={zerarDados} botao="Zerar dados…" titulo="Zerar dados" confirmar="Apagar tudo agora" perigo palavra="ZERAR"
            avisos={[
              <><b>Atenção:</b> todos os atendimentos, fechamentos (com NF e pagamentos) e despesas serão apagados para sempre.</>,
              <><b>Última chance.</b> Depois disso não existe recuperação, a não ser por backup do Supabase. Se tem certeza, digite a palavra abaixo.</>,
            ]}
            className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="cadastros" className="h-4 w-4 accent-red-600" /> Apagar também as clínicas e os laudistas cadastrados
            </label>
          </FormConfirmado>
        </section>
      )}
    </div>
  );
}
