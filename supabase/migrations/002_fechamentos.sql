-- =====================================================================
-- Radial Vet — V2: fechamento mensal por clínica, NF e pagamento
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (precisa ter rodado o 001_inicial.sql antes; pode rodar de novo sem problema)
-- =====================================================================

-- ---------- Fechamentos (uma linha por clínica por mês) ----------
create table if not exists fechamentos (
  id               uuid primary key default gen_random_uuid(),
  clinica_id       uuid not null references clinicas(id),
  mes              text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),  -- AAAA-MM
  status           text not null default 'rascunho'
                   check (status in ('rascunho','enviado','conferido','nf_emitida','pago')),
  numero_nf        text,
  data_envio_nf    date,
  data_vencimento  date,
  data_pagamento   date,
  valor_pago       numeric(10,2),
  observacoes      text,
  criado_por       uuid references perfis(id) default auth.uid(),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  unique (clinica_id, mes)
);
create index if not exists fechamentos_mes on fechamentos (mes);

-- Cada atendimento aponta para o fechamento em que foi cobrado (vazio = ainda em aberto)
alter table atendimentos add column if not exists fechamento_id uuid references fechamentos(id) on delete set null;
create index if not exists atendimentos_fechamento on atendimentos (fechamento_id);

-- ---------- Segurança (RLS) ----------
alter table fechamentos enable row level security;
drop policy if exists membros_tudo on fechamentos;
create policy membros_tudo on fechamentos for all using (eh_membro()) with check (eh_membro());

-- ---------- Mantém a cobrança dos atendimentos em sincronia com o fechamento ----------
-- rascunho / enviado / conferido  -> atendimentos "fechado"
-- nf_emitida                      -> atendimentos "nf_emitida"
-- pago                            -> atendimentos "pago"
create or replace function public.sincronizar_cobranca()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  -- só no UPDATE com mudança de status (no INSERT ainda não há atendimentos ligados)
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      update atendimentos
         set status_cobranca = case new.status
               when 'nf_emitida' then 'nf_emitida'
               when 'pago' then 'pago'
               else 'fechado' end
       where fechamento_id = new.id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists fechamentos_sincroniza on fechamentos;
create trigger fechamentos_sincroniza before insert or update on fechamentos
for each row execute function public.sincronizar_cobranca();

-- Ao reabrir (excluir) um fechamento, os atendimentos voltam para "em aberto"
create or replace function public.reabrir_atendimentos()
returns trigger language plpgsql as $$
begin
  update atendimentos set status_cobranca = 'aberto', fechamento_id = null where fechamento_id = old.id;
  return old;
end $$;

drop trigger if exists fechamentos_reabre on fechamentos;
create trigger fechamentos_reabre before delete on fechamentos
for each row execute function public.reabrir_atendimentos();

-- ---------- Fechar o mês de uma clínica (tudo de uma vez, sem deixar pela metade) ----------
create or replace function public.criar_fechamento(p_clinica uuid, p_mes text)
returns uuid language plpgsql as $$
declare
  v_id uuid;
  v_dia int;
  v_inicio date := to_date(p_mes || '-01', 'YYYY-MM-DD');
begin
  select least(coalesce(dia_vencimento, 15), 28) into v_dia from configuracoes where id = 1;

  insert into fechamentos (clinica_id, mes, data_vencimento)
  values (p_clinica, p_mes, (v_inicio + interval '1 month' + ((v_dia - 1) * interval '1 day'))::date)
  returning id into v_id;

  update atendimentos
     set fechamento_id = v_id, status_cobranca = 'fechado'
   where clinica_id = p_clinica
     and data >= v_inicio and data < (v_inicio + interval '1 month')
     and fechamento_id is null;

  return v_id;
end $$;

-- Inclui num fechamento já existente os atendimentos lançados depois dele
create or replace function public.incluir_novos_atendimentos(p_fechamento uuid)
returns int language plpgsql as $$
declare
  v_fech fechamentos%rowtype;
  v_inicio date;
  v_qtd int;
begin
  select * into v_fech from fechamentos where id = p_fechamento;
  if not found then return 0; end if;
  v_inicio := to_date(v_fech.mes || '-01', 'YYYY-MM-DD');

  update atendimentos
     set fechamento_id = v_fech.id,
         status_cobranca = case v_fech.status when 'nf_emitida' then 'nf_emitida' when 'pago' then 'pago' else 'fechado' end
   where clinica_id = v_fech.clinica_id
     and data >= v_inicio and data < (v_inicio + interval '1 month')
     and fechamento_id is null;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end $$;
