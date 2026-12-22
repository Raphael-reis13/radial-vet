-- =====================================================================
-- Radial Vet — V3.7: número sequencial nas despesas (reaproveita excluídos)
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema).
--
-- O que faz:
--  1) Cada despesa ganha um número sequencial (1, 2, 3...) para facilitar
--     marcar como paga pelo Telegram (ex.: "despesa 5 paga").
--  2) As despesas já existentes são numeradas na ordem em que aconteceram.
--  3) Ao excluir uma despesa, o próximo lançamento reaproveita o menor
--     número livre (mesma regra dos atendimentos na migração 017).
-- =====================================================================

-- ---------- 1) Coluna e numeração das despesas existentes ----------
alter table public.despesas add column if not exists numero bigint;

do $$
declare v_max bigint;
begin
  select coalesce(max(numero), 0) into v_max from public.despesas;
  update public.despesas d
     set numero = v_max + o.n
    from (
      select id, row_number() over (order by data, criado_em, id) as n
        from public.despesas where numero is null
    ) o
   where d.id = o.id;
end $$;

alter table public.despesas alter column numero set not null;
create unique index if not exists despesas_numero_unico on public.despesas (numero);

-- ---------- 2) Próximo número livre (reaproveita excluídos) ----------
create or replace function public.proximo_numero_despesa()
returns bigint language plpgsql as $$
declare v bigint;
begin
  perform pg_advisory_xact_lock(hashtext('despesas_numero'));
  if not exists (select 1 from public.despesas where numero = 1) then
    return 1;
  end if;
  select min(d.numero) + 1 into v
    from public.despesas d
   where not exists (select 1 from public.despesas b where b.numero = d.numero + 1);
  return coalesce(v, 1);
end $$;

create or replace function public.definir_numero_despesa()
returns trigger language plpgsql as $$
begin
  if new.numero is null then
    new.numero := public.proximo_numero_despesa();
  end if;
  return new;
end $$;

alter table public.despesas alter column numero drop default;

drop trigger if exists despesas_numero on public.despesas;
create trigger despesas_numero
  before insert on public.despesas
  for each row execute function public.definir_numero_despesa();

-- ---------- 3) Demonstração (schema demo): mesma coluna ----------
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'demo') then
    return;
  end if;
  execute 'create sequence if not exists demo.despesas_numero_seq';
  execute 'alter table demo.despesas add column if not exists numero bigint';
  execute 'update demo.despesas set numero = nextval(''demo.despesas_numero_seq'') where numero is null';
  execute 'alter table demo.despesas alter column numero set default nextval(''demo.despesas_numero_seq'')';
  execute 'alter table demo.despesas alter column numero set not null';
end $$;
