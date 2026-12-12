-- =====================================================================
-- Radial Vet — V2.4: situação da despesa (paga ou a pagar)
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema)
-- =====================================================================
-- Só para o dono conferir se já pagou. Não amarra com nenhum outro cálculo.
alter table despesas add column if not exists pago boolean not null default false;
