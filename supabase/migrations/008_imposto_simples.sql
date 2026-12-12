-- =====================================================================
-- Radial Vet — V2.5: estimativa do Simples Nacional
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================
alter table configuracoes add column if not exists imposto_modo text not null default 'simples';       -- 'simples' ou 'fixo'
alter table configuracoes add column if not exists simples_anexo text not null default '3';            -- '3' ou '5'
alter table configuracoes add column if not exists pro_labore numeric(12,2) not null default 0;        -- retirada mensal (INSS 11%)
alter table configuracoes add column if not exists faturamento_mensal_anterior numeric(12,2) not null default 0; -- média mensal antes do sistema
