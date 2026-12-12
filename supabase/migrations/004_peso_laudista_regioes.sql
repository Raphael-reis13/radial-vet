-- =====================================================================
-- Radial Vet — V2.2: peso do animal, dados do laudista e regiões personalizadas
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================

-- Peso do animal em kg (ex.: 9,400)
alter table atendimentos add column if not exists peso_kg numeric(6,3) check (peso_kg is null or peso_kg >= 0);

-- Laudista: autônomo (com CPF/CNPJ) ou vinculado a uma empresa
alter table laudistas add column if not exists autonomo  boolean not null default false;
alter table laudistas add column if not exists empresa   text;
alter table laudistas add column if not exists documento text;  -- CPF ou CNPJ (só dígitos)

-- Regiões de raio-x criadas pela equipe (aparecem na lista de região do atendimento)
create table if not exists regioes (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  criado_em timestamptz not null default now()
);
create unique index if not exists regioes_nome_unico on regioes (lower(nome));

alter table regioes enable row level security;
drop policy if exists membros_tudo on regioes;
create policy membros_tudo on regioes for all using (eh_membro()) with check (eh_membro());
