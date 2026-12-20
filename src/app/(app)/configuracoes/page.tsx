import Link from "next/link";
import { carregarConfig, exigirUsuario } from "@/lib/dados";
import { FormAcao } from "@/components/form-acao";
import { Ajuda } from "@/components/ajuda";
import { infoLogo } from "@/lib/marca";
import { LogoEmpresa } from "./logo-empresa";
import { adicionarRegiao, adicionarWhatsapp, removerRegiao, removerWhatsapp, salvarConfiguracoes, salvarPerfil } from "../cadastros-acoes";

type Perfil = { id: string; nome: string; email: string | null; papel: string; ativo: boolean };

export default async function Configuracoes() {
  const { supabase, user, perfil } = await exigirUsuario();
  const admin = perfil?.papel === "admin";
  const [config, logo, { data: perfis }, { data: numeros }, { data: regioes }] = await Promise.all([
    carregarConfig(),
    infoLogo(),
    supabase.from("perfis").select("*").order("nome"),
    supabase.from("whatsapp_autorizados").select("id, numero, usuario_id").order("criado_em"),
    supabase.from("regioes").select("id, nome").order("nome"),
  ]);
  const usuarios = (perfis ?? []) as Perfil[];
  const nomeDe = (id: string) => usuarios.find((u) => u.id === id)?.nome ?? "—";
  const fmtNum = (n: string) => n.replace(/^(\d{2})(\d{2})(\d{4,5})(\d{4})$/, "+$1 ($2) $3-$4");

  const campoNum = (nome: keyof typeof config, rotulo: string, passo = "0.01") => (
    <div>
      <label className="rotulo">{rotulo}</label>
      <input name={nome} type="number" step={passo} min={0} required disabled={!admin} className="campo"
        defaultValue={String(config[nome] ?? "")} />
    </div>
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-marinho">Ajustes</h1>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">Meu perfil</h2>
        <p className="mb-3 text-sm text-slate-500">{user.email} · <Link href="/perfil" className="text-turquesa hover:underline">trocar e-mail, senha e outras opções</Link></p>
        <FormAcao acao={salvarPerfil} className="flex flex-wrap items-end gap-3">
          <div className="min-w-60 flex-1"><label className="rotulo">Nome</label><input name="nome" spellCheck={false} className="campo" defaultValue={perfil?.nome ?? ""} /></div>
        </FormAcao>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">Marca da empresa</h2>
        <LogoEmpresa versao={logo?.atualizadoEm ?? null} admin={admin} />
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">Tabela de preços padrão e financeiro</h2>
        {!admin && <p className="mb-3 text-sm text-amber-700">Somente o administrador pode alterar.</p>}
        <FormAcao acao={salvarConfiguracoes} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {campoNum("preco_1", "1 projeção (R$)")}
          {campoNum("preco_2", "2 projeções (R$)")}
          {campoNum("preco_3", "3 projeções (R$)")}
          {campoNum("preco_extra", "Proj. extra (R$)")}
          {campoNum("preco_ecg", "ECG (R$)")}
          {campoNum("multiplicador_plantao", "Plantão (× valor)")}
          {campoNum("valor_laudo_padrao", "Laudo padrão (R$)")}
          {campoNum("dia_vencimento", "Vencimento (dia)", "1")}
          <div className="sm:col-span-3 lg:col-span-5 mt-2 border-t border-slate-100 pt-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-marinho">
              Imposto
              <Ajuda titulo="Como funciona">
                <p>No Simples Nacional o imposto (DAS) é sobre o faturamento, sem descontar despesas ou repasses. A faixa depende do faturamento dos últimos 12 meses. O pró-labore paga INSS de 11% e conta no Fator R: para o Anexo III, a folha precisa ser pelo menos 28% do faturamento.</p>
              </Ajuda>
            </h3>
          </div>
          <div>
            <label className="rotulo flex min-h-[2.4rem] items-end">Regime</label>
            <select name="imposto_modo" disabled={!admin} className="campo" defaultValue={config.imposto_modo ?? "simples"}>
              <option value="simples">Simples Nacional</option>
              <option value="fixo">Alíquota fixa</option>
            </select>
          </div>
          <div>
            <label className="rotulo flex min-h-[2.4rem] items-end">Anexo</label>
            <select name="simples_anexo" disabled={!admin} className="campo" defaultValue={config.simples_anexo ?? "3"}>
              <option value="3">Anexo III</option>
              <option value="5">Anexo V</option>
            </select>
          </div>
          <div>
            <label className="rotulo flex min-h-[2.4rem] items-end">Pró-labore mensal (R$)</label>
            <input name="pro_labore" type="number" step="0.01" min={0} disabled={!admin} className="campo" defaultValue={String(config.pro_labore ?? 0)} />
          </div>
          <div>
            <label className="rotulo flex min-h-[2.4rem] items-end">Faturamento médio antes do sistema (R$/mês)</label>
            <input name="faturamento_mensal_anterior" type="number" step="0.01" min={0} disabled={!admin} className="campo" defaultValue={String(config.faturamento_mensal_anterior ?? 0)} />
          </div>
          <div>
            <label className="rotulo flex min-h-[2.4rem] items-end">Alíquota fixa (%) — só no regime fixo</label>
            <input name="aliquota_imposto" type="number" step="0.01" min={0} required disabled={!admin} className="campo" defaultValue={String(config.aliquota_imposto ?? 0)} />
          </div>
          <div className="sm:col-span-2"><label className="rotulo">Empresa</label><input name="empresa_nome" disabled={!admin} className="campo" defaultValue={config.empresa_nome} /></div>
          <div><label className="rotulo">CNPJ</label><input name="empresa_cnpj" disabled={!admin} className="campo" defaultValue={config.empresa_cnpj ?? ""} /></div>
          <div><label className="rotulo">Telefone</label><input name="empresa_telefone" disabled={!admin} className="campo" defaultValue={config.empresa_telefone ?? ""} /></div>
          <div><label className="rotulo">E-mail</label><input name="empresa_email" disabled={!admin} className="campo" defaultValue={config.empresa_email ?? ""} /></div>
          <div className="sm:col-span-2"><label className="rotulo">Chave Pix (aparece no PDF de cobrança)</label><input name="chave_pix" disabled={!admin} className="campo" placeholder="CNPJ, e-mail, telefone ou chave aleatória" defaultValue={config.chave_pix ?? ""} /></div>
          <div className="sm:col-span-2">
            <label className="rotulo">Dados bancários para transferência (aparecem no PDF se você escolher &quot;Transferência bancária&quot;)</label>
            <textarea name="dados_bancarios" rows={4} disabled={!admin} className="campo" maxLength={400}
              placeholder={"Uma informação por linha. Ex.:\nBanco Inter (077)\nAgência 0001 · Conta corrente 12345-6\nRadial Vet LTDA · CNPJ 00.000.000/0001-00"}
              defaultValue={config.dados_bancarios ?? ""} />
          </div>
        </FormAcao>
        <p className="mt-3 text-xs text-slate-400">Mudanças na tabela valem para os próximos lançamentos; atendimentos já lançados mantêm o valor gravado.</p>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">Regiões de raio-x personalizadas</h2>
        <p className="mb-3 text-sm text-slate-500">
          Aparecem na lista de região do atendimento, em &quot;Suas regiões&quot;. Quando alguém digita uma região nova em &quot;Outra&quot;, ela entra aqui sozinha.
        </p>
        <ul className="mb-3 flex flex-wrap gap-2">
          {(regioes ?? []).map((r) => (
            <li key={r.id} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pr-1 pl-3 text-sm">
              {r.nome}
              <form action={removerRegiao}>
                <input type="hidden" name="id" value={r.id} />
                <button title="Remover" className="rounded-full px-2 text-slate-400 hover:bg-red-100 hover:text-red-600">×</button>
              </form>
            </li>
          ))}
          {(regioes ?? []).length === 0 && <li className="text-sm text-slate-400">Nenhuma região personalizada ainda.</li>}
        </ul>
        <FormAcao acao={adicionarRegiao} botao="Adicionar região" resetar className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1"><label className="rotulo">Nova região</label><input name="nome" required maxLength={60} placeholder="ex.: Esôfago contrastado" className="campo" /></div>
        </FormAcao>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold text-marinho">WhatsApp autorizados</h2>
        <p className="mb-3 text-sm text-slate-500">Números que poderão lançar atendimentos por áudio ou texto (ativado na V3).</p>
        <ul className="mb-3 divide-y divide-slate-100">
          {(numeros ?? []).map((w) => (
            <li key={w.id} className="flex items-center justify-between py-2 text-sm">
              <span><b>{fmtNum(w.numero)}</b> <span className="text-slate-500">· {nomeDe(w.usuario_id)}</span></span>
              <form action={removerWhatsapp}>
                <input type="hidden" name="id" value={w.id} />
                <button className="text-xs text-red-600 hover:underline">Remover</button>
              </form>
            </li>
          ))}
          {(numeros ?? []).length === 0 && <li className="py-2 text-sm text-slate-400">Nenhum número cadastrado.</li>}
        </ul>
        <FormAcao acao={adicionarWhatsapp} botao="Autorizar número" resetar className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1"><label className="rotulo">Número</label><input name="numero" type="tel" required placeholder="55 31 99999-9999" className="campo" /></div>
          {admin && (
            <div className="min-w-48">
              <label className="rotulo">Usuário</label>
              <select name="usuario_id" className="campo" defaultValue={user.id}>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </div>
          )}
        </FormAcao>
      </section>

      {admin && (
        <section className="card">
          <h2 className="mb-1 font-bold text-marinho">Usuários</h2>
          <p className="mb-3 text-sm text-slate-500">
            Para criar um novo acesso: Supabase → Authentication → Users → <i>Add user</i> (e-mail e senha). Ele aparece aqui em seguida.
          </p>
          <div className="space-y-3">
            {usuarios.filter((u) => u.id !== user.id).map((u) => (
              <FormAcao key={u.id} acao={salvarPerfil} className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
                <input type="hidden" name="id" value={u.id} />
                <div className="min-w-48 flex-1"><label className="rotulo">{u.email}</label><input name="nome" className="campo" defaultValue={u.nome} /></div>
                <div>
                  <label className="rotulo">Papel</label>
                  <select name="papel" className="campo" defaultValue={u.papel}>
                    <option value="funcionario">Funcionário</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={u.ativo} className="h-4 w-4 accent-turquesa" /> Ativo</label>
              </FormAcao>
            ))}
            {usuarios.length <= 1 && <p className="text-sm text-slate-400">Só você por enquanto.</p>}
          </div>
        </section>
      )}
    </div>
  );
}
