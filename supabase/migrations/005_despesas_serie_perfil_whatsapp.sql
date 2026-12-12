-- =====================================================================
-- Radial Vet — V2.3 + V3: despesas recorrentes, categorias, perfil e WhatsApp
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================

-- ---------- Despesas: séries recorrentes ----------
-- Despesas lançadas juntas ("repetir por N meses") compartilham o mesmo serie_id.
-- Assim dá para editar/excluir "só esta", "esta e as próximas" ou "todas".
alter table despesas add column if not exists serie_id uuid;
create index if not exists despesas_serie on despesas (serie_id, data);

-- ---------- Categorias de despesa criadas pela equipe ----------
-- (as 5 categorias fixas ficam no código; estas são as extras)
create table if not exists categorias_despesa (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  criado_em timestamptz not null default now()
);
create unique index if not exists categorias_despesa_nome_unico on categorias_despesa (lower(nome));
alter table categorias_despesa enable row level security;
drop policy if exists membros_tudo on categorias_despesa;
create policy membros_tudo on categorias_despesa for all using (eh_membro()) with check (eh_membro());

-- ---------- Perfil: corrige usuários sem linha em "perfis" ----------
-- Um usuário criado antes do gatilho (ou com a linha apagada) entrava, mas o nome/papel não apareciam.
insert into perfis (id, email, nome, papel)
select u.id, u.email, split_part(u.email, '@', 1), 'funcionario'
from auth.users u
where not exists (select 1 from perfis p where p.id = u.id);

-- Todo usuário sempre consegue ler a própria linha (mesmo desativado, para o aviso aparecer certo).
drop policy if exists le_proprio on perfis;
create policy le_proprio on perfis for select using (id = auth.uid());

-- O sistema chama esta função se, ao entrar, não existir perfil: ela cria a linha que faltava.
create or replace function public.garantir_perfil()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, email, nome, papel)
  select u.id, u.email, split_part(u.email, '@', 1), 'funcionario'
  from auth.users u
  where u.id = auth.uid()
  on conflict (id) do nothing;
end $$;
revoke all on function public.garantir_perfil() from public;
grant execute on function public.garantir_perfil() to authenticated;

-- ---------- WhatsApp (V3) ----------
-- Rascunho de atendimento aguardando o "sim" de quem mandou a mensagem (um por número).
create table if not exists whatsapp_rascunhos (
  numero     text primary key,               -- chave do número (ver src/lib/whatsapp/numero.ts)
  usuario_id uuid references perfis(id) on delete cascade,
  dados      jsonb not null,
  criado_em  timestamptz not null default now()
);

-- Mensagens já processadas (a Meta pode reenviar a mesma; assim não lançamos duas vezes).
create table if not exists whatsapp_mensagens (
  id          text primary key,              -- id da mensagem na Meta (wamid...)
  recebido_em timestamptz not null default now()
);

-- Sem políticas de propósito: só o servidor (chave service role) acessa essas duas tabelas.
alter table whatsapp_rascunhos enable row level security;
alter table whatsapp_mensagens enable row level security;
