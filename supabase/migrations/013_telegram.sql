-- =====================================================================
-- Radial Vet — V3.1: Telegram (lançar atendimento por texto ou áudio no bot)
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================

-- ---------- Vínculo: qual chat do Telegram pertence a qual usuário ----------
-- Um Telegram por usuário e um usuário por chat. Quem grava é o servidor (webhook, chave service role)
-- quando a pessoa manda o código no bot; o usuário só consegue ler e remover o próprio vínculo.
create table if not exists telegram_vinculos (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique references perfis(id) on delete cascade,
  chat_id    bigint not null unique,
  username   text,                       -- @usuario no Telegram (pode não existir)
  nome       text,                       -- nome mostrado no Telegram
  criado_em  timestamptz not null default now()
);
alter table telegram_vinculos enable row level security;
drop policy if exists le_proprio on telegram_vinculos;
create policy le_proprio on telegram_vinculos for select using (usuario_id = auth.uid());
drop policy if exists apaga_proprio on telegram_vinculos;
create policy apaga_proprio on telegram_vinculos for delete using (usuario_id = auth.uid());

-- ---------- Código de vínculo (vale 15 minutos) ----------
create table if not exists telegram_codigos (
  codigo     text primary key,
  usuario_id uuid not null references perfis(id) on delete cascade,
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null default now() + interval '15 minutes'
);
alter table telegram_codigos enable row level security;
drop policy if exists proprio_tudo on telegram_codigos;
create policy proprio_tudo on telegram_codigos for all
  using (usuario_id = auth.uid() and eh_membro())
  with check (usuario_id = auth.uid() and eh_membro());

-- ---------- Atendimentos podem vir do Telegram ----------
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.atendimentos'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%origem%'
  loop
    execute format('alter table public.atendimentos drop constraint %I', c);
  end loop;
  alter table public.atendimentos add constraint atendimentos_origem_check
    check (origem in ('sistema','whatsapp','email','importacao','telegram'));
end $$;

-- Os rascunhos (whatsapp_rascunhos) e as mensagens já processadas (whatsapp_mensagens) são
-- reaproveitados pelo Telegram, com chaves "tg:<chat>" e "tg:<update>". Nada a criar para isso.
