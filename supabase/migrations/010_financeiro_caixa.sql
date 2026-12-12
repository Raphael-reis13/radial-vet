-- =====================================================================
-- Radial Vet — V2.8: a receber, repasse pago, caixa e condição de pagamento
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema). Rode ANTES de publicar a versão nova do sistema.
-- =====================================================================

-- Como cada clínica paga (texto livre): "Pix a cada exame", "Boleto no fim do mês", "Fecha dia 25"...
alter table clinicas add column if not exists condicao_pagamento text;

-- Data em que um atendimento avulso (fora de fechamento) foi pago. Os fechados usam a data do fechamento.
alter table atendimentos add column if not exists data_pagamento date;

-- Repasse ao laudista: marcar como pago, com a data
alter table fechamentos_laudista add column if not exists pago boolean not null default false;
alter table fechamentos_laudista add column if not exists data_pagamento date;
