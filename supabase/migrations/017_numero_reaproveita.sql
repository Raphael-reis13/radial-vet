-- =====================================================================
-- Radial Vet — V3.6: o número do atendimento reaproveita o que foi excluído
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema).
--
-- Antes: excluiu o 11 e o 12, o próximo atendimento virava 13.
-- Agora: o próximo atendimento ocupa o MENOR número livre (11, depois 12, depois 13...).
-- Os atendimentos que já existem não mudam de número.
-- =====================================================================

create or replace function public.proximo_numero_atendimento()
returns bigint language plpgsql as $$
declare v bigint;
begin
  -- evita dois lançamentos simultâneos pegarem o mesmo número
  perform pg_advisory_xact_lock(hashtext('atendimentos_numero'));
  if not exists (select 1 from public.atendimentos where numero = 1) then
    return 1;
  end if;
  select min(a.numero) + 1 into v
    from public.atendimentos a
   where not exists (select 1 from public.atendimentos b where b.numero = a.numero + 1);
  return coalesce(v, 1);
end $$;

create or replace function public.definir_numero_atendimento()
returns trigger language plpgsql as $$
begin
  if new.numero is null then
    new.numero := public.proximo_numero_atendimento();
  end if;
  return new;
end $$;

alter table public.atendimentos alter column numero drop default;

drop trigger if exists atendimentos_numero on public.atendimentos;
create trigger atendimentos_numero
  before insert on public.atendimentos
  for each row execute function public.definir_numero_atendimento();
