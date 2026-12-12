-- =====================================================================
-- Radial Vet — V2.5: fechamento do mês dos laudistas
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================
-- Guarda uma "foto" do mês (quantidade de laudos e valor) no momento do fechamento.
-- Se depois entrar laudo novo, o sistema compara com a foto e avisa que o PDF mudou.
create table if not exists fechamentos_laudista (
  id uuid primary key default gen_random_uuid(),
  laudista_id uuid not null references laudistas(id) on delete cascade,
  mes text not null,
  qtd integer not null default 0,
  total numeric(12,2) not null default 0,
  fechado_em timestamptz not null default now(),
  unique (laudista_id, mes)
);
alter table fechamentos_laudista enable row level security;
drop policy if exists membros_tudo on fechamentos_laudista;
create policy membros_tudo on fechamentos_laudista for all using (eh_membro()) with check (eh_membro());
