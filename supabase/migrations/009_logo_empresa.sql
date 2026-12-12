-- =====================================================================
-- Radial Vet — V2.7: logo da empresa enviada pelo próprio sistema (Ajustes)
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- A logo fica no banco (não no repositório do GitHub), visível só para usuários logados.
-- =====================================================================
create table if not exists empresa_logo (
  id             int primary key default 1 check (id = 1),
  tipo           text not null check (tipo in ('png', 'jpg')),
  dados          text not null,          -- imagem em base64
  atualizado_em  timestamptz not null default now()
);

alter table empresa_logo enable row level security;

drop policy if exists logo_le on empresa_logo;
create policy logo_le on empresa_logo for select using (eh_membro());

drop policy if exists logo_admin on empresa_logo;
create policy logo_admin on empresa_logo for all using (eh_admin()) with check (eh_admin());
