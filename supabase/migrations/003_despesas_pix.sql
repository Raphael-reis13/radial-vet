-- =====================================================================
-- Radial Vet — V2.1: despesas operacionais e chave Pix
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================

-- ---------- Despesas operacionais (abatem do lucro estimado) ----------
create table if not exists despesas (
  id          uuid primary key default gen_random_uuid(),
  data        date not null default current_date,
  categoria   text not null default 'Outros',
  descricao   text not null,
  valor       numeric(10,2) not null check (valor >= 0),
  observacoes text,
  criado_por  uuid references perfis(id) default auth.uid(),
  criado_em   timestamptz not null default now()
);
create index if not exists despesas_data on despesas (data desc);

alter table despesas enable row level security;
drop policy if exists membros_tudo on despesas;
create policy membros_tudo on despesas for all using (eh_membro()) with check (eh_membro());

-- ---------- Chave Pix da empresa (aparece no PDF de cobrança) ----------
alter table configuracoes add column if not exists chave_pix text;
