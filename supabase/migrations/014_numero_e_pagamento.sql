-- =====================================================================
-- Radial Vet — V3.2: número do atendimento e pagamento por atendimento
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema). Rode ANTES de publicar a versão nova do sistema.
--
-- O que faz:
--  1) Cada atendimento ganha um número sequencial ("ordem de serviço"): 1, 2, 3...
--     Os que já existem são numerados na ordem em que aconteceram (data, hora).
--  2) Cada atendimento guarda como foi pago: forma (Pix, boleto...), conta que recebeu,
--     observação e data. A data do pagamento já existia (migração 010).
--  3) Um atendimento pago antes do fechamento CONTINUA pago quando o fechamento mudar de
--     situação (NF emitida, pago...) ou quando o mês for fechado. Antes, o fechamento
--     sobrescrevia a cobrança de todos os atendimentos dele.
-- =====================================================================

-- Pausa o gatilho que carimba "alterado em" para não marcar todos os atendimentos como alterados
alter table atendimentos disable trigger atendimentos_atualizacao;

-- ---------- 1) Número do atendimento ----------
create sequence if not exists atendimentos_numero_seq;
alter table atendimentos add column if not exists numero bigint;

do $$
declare v_max bigint;
begin
  select coalesce(max(numero), 0) into v_max from atendimentos;
  update atendimentos a
     set numero = v_max + o.n
    from (
      select id, row_number() over (order by data, hora nulls first, criado_em, id) as n
        from atendimentos where numero is null
    ) o
   where a.id = o.id;
end $$;

select setval('atendimentos_numero_seq', coalesce((select max(numero) from atendimentos), 0) + 1, false);
alter table atendimentos alter column numero set default nextval('atendimentos_numero_seq');
alter table atendimentos alter column numero set not null;
create unique index if not exists atendimentos_numero_unico on atendimentos (numero);

-- ---------- 2) Como foi pago ----------
alter table atendimentos add column if not exists forma_pagamento text;      -- Pix, Boleto, Cartão de crédito...
alter table atendimentos add column if not exists conta_recebimento text;    -- conta onde o dinheiro entrou
alter table atendimentos add column if not exists obs_pagamento text;        -- anotações (comprovante, parcela...)
-- true = foi quitado junto com o fechamento (não individualmente). Serve para não confundir os dois casos.
alter table atendimentos add column if not exists pago_via_fechamento boolean not null default false;

-- O que já estava pago dentro de um fechamento pago foi quitado pelo fechamento
update atendimentos a
   set pago_via_fechamento = true
  from fechamentos f
 where a.fechamento_id = f.id and f.status = 'pago' and a.status_cobranca = 'pago' and not a.pago_via_fechamento;

alter table atendimentos enable trigger atendimentos_atualizacao;

-- ---------- 3) Fechamento não pisa em quem já pagou ----------
create or replace function public.sincronizar_cobranca()
returns trigger language plpgsql as $$
declare v_novo text;
begin
  new.atualizado_em := now();
  -- só no UPDATE com mudança de status (no INSERT ainda não há atendimentos ligados)
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    v_novo := case new.status when 'nf_emitida' then 'nf_emitida' when 'pago' then 'pago' else 'fechado' end;
    if new.status = 'pago' then
      -- fechamento pago: quita o que ainda estava pendente (quem pagou antes mantém forma e data)
      update atendimentos
         set status_cobranca = 'pago', pago_via_fechamento = true,
             data_pagamento = coalesce(new.data_pagamento, (now() at time zone 'America/Sao_Paulo')::date)
       where fechamento_id = new.id and status_cobranca <> 'pago';
    else
      if old.status = 'pago' then
        -- saiu de "pago": volta só o que o próprio fechamento tinha quitado
        update atendimentos
           set status_cobranca = v_novo, pago_via_fechamento = false, data_pagamento = null
         where fechamento_id = new.id and pago_via_fechamento;
      end if;
      update atendimentos set status_cobranca = v_novo where fechamento_id = new.id and status_cobranca <> 'pago';
    end if;
  end if;
  return new;
end $$;

-- Ao reabrir (excluir) um fechamento: o que foi pago avulso continua pago; o resto volta para "em aberto"
create or replace function public.reabrir_atendimentos()
returns trigger language plpgsql as $$
begin
  update atendimentos
     set status_cobranca = case when status_cobranca = 'pago' and not pago_via_fechamento then 'pago' else 'aberto' end,
         data_pagamento  = case when status_cobranca = 'pago' and not pago_via_fechamento then data_pagamento else null end,
         pago_via_fechamento = false,
         fechamento_id = null
   where fechamento_id = old.id;
  return old;
end $$;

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
     set fechamento_id = v_id,
         status_cobranca = case when status_cobranca = 'pago' then 'pago' else 'fechado' end
   where clinica_id = p_clinica
     and data >= v_inicio and data < (v_inicio + interval '1 month')
     and fechamento_id is null;

  return v_id;
end $$;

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
         pago_via_fechamento = case when status_cobranca = 'pago' then pago_via_fechamento else (v_fech.status = 'pago') end,
         status_cobranca = case
           when status_cobranca = 'pago' then 'pago'
           when v_fech.status = 'nf_emitida' then 'nf_emitida'
           when v_fech.status = 'pago' then 'pago'
           else 'fechado' end
   where clinica_id = v_fech.clinica_id
     and data >= v_inicio and data < (v_inicio + interval '1 month')
     and fechamento_id is null;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end $$;

-- ---------- 4) Demonstração (schema demo): mesmas colunas e regras ----------
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'demo') then
    return;
  end if;

  execute 'create sequence if not exists demo.atendimentos_numero_seq';
  execute 'alter table demo.atendimentos add column if not exists numero bigint';
  execute 'update demo.atendimentos set numero = nextval(''demo.atendimentos_numero_seq'') where numero is null';
  execute 'alter table demo.atendimentos alter column numero set default nextval(''demo.atendimentos_numero_seq'')';
  execute 'alter table demo.atendimentos alter column numero set not null';
  execute 'alter table demo.atendimentos add column if not exists forma_pagamento text';
  execute 'alter table demo.atendimentos add column if not exists conta_recebimento text';
  execute 'alter table demo.atendimentos add column if not exists obs_pagamento text';
  execute 'alter table demo.atendimentos add column if not exists pago_via_fechamento boolean not null default false';

  execute $demo$
    create or replace function demo.sincronizar_cobranca() returns trigger language plpgsql as $f$
    declare v_novo text;
    begin
      new.atualizado_em := now();
      if tg_op = 'UPDATE' and new.status is distinct from old.status then
        v_novo := case new.status when 'nf_emitida' then 'nf_emitida' when 'pago' then 'pago' else 'fechado' end;
        if new.status = 'pago' then
          update demo.atendimentos
             set status_cobranca = 'pago', pago_via_fechamento = true,
                 data_pagamento = coalesce(new.data_pagamento, (now() at time zone 'America/Sao_Paulo')::date)
           where fechamento_id = new.id and status_cobranca <> 'pago';
        else
          if old.status = 'pago' then
            update demo.atendimentos
               set status_cobranca = v_novo, pago_via_fechamento = false, data_pagamento = null
             where fechamento_id = new.id and pago_via_fechamento;
          end if;
          update demo.atendimentos set status_cobranca = v_novo where fechamento_id = new.id and status_cobranca <> 'pago';
        end if;
      end if;
      return new;
    end $f$
  $demo$;

  execute $demo$
    create or replace function demo.reabrir_atendimentos() returns trigger language plpgsql as $f$
    begin
      update demo.atendimentos
         set status_cobranca = case when status_cobranca = 'pago' and not pago_via_fechamento then 'pago' else 'aberto' end,
             data_pagamento  = case when status_cobranca = 'pago' and not pago_via_fechamento then data_pagamento else null end,
             pago_via_fechamento = false,
             fechamento_id = null
       where fechamento_id = old.id;
      return old;
    end $f$
  $demo$;

  execute $demo$
    create or replace function demo.criar_fechamento(p_clinica uuid, p_mes text) returns uuid language plpgsql as $f$
    declare
      v_id uuid;
      v_dia int;
      v_inicio date := to_date(p_mes || '-01', 'YYYY-MM-DD');
    begin
      select least(coalesce(dia_vencimento, 15), 28) into v_dia from demo.configuracoes where dono = auth.uid();
      v_dia := coalesce(v_dia, 15);
      insert into demo.fechamentos (clinica_id, mes, data_vencimento)
      values (p_clinica, p_mes, (v_inicio + interval '1 month' + ((v_dia - 1) * interval '1 day'))::date)
      returning id into v_id;
      update demo.atendimentos
         set fechamento_id = v_id,
             status_cobranca = case when status_cobranca = 'pago' then 'pago' else 'fechado' end
       where dono = auth.uid() and clinica_id = p_clinica
         and data >= v_inicio and data < (v_inicio + interval '1 month')
         and fechamento_id is null;
      return v_id;
    end $f$
  $demo$;

  execute $demo$
    create or replace function demo.incluir_novos_atendimentos(p_fechamento uuid) returns int language plpgsql as $f$
    declare
      v_fech demo.fechamentos%rowtype;
      v_inicio date;
      v_qtd int;
    begin
      select * into v_fech from demo.fechamentos where id = p_fechamento and dono = auth.uid();
      if not found then return 0; end if;
      v_inicio := to_date(v_fech.mes || '-01', 'YYYY-MM-DD');
      update demo.atendimentos
         set fechamento_id = v_fech.id,
             pago_via_fechamento = case when status_cobranca = 'pago' then pago_via_fechamento else (v_fech.status = 'pago') end,
             status_cobranca = case
               when status_cobranca = 'pago' then 'pago'
               when v_fech.status = 'nf_emitida' then 'nf_emitida'
               when v_fech.status = 'pago' then 'pago'
               else 'fechado' end
       where dono = auth.uid() and clinica_id = v_fech.clinica_id
         and data >= v_inicio and data < (v_inicio + interval '1 month')
         and fechamento_id is null;
      get diagnostics v_qtd = row_count;
      return v_qtd;
    end $f$
  $demo$;
end $$;
