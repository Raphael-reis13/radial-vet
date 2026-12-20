-- =====================================================================
-- Radial Vet — V3.4: mais de um Telegram no mesmo perfil
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema). Rode ANTES de publicar a versão nova do sistema.
--
-- Antes: cada perfil aceitava um único Telegram. Agora um perfil pode ter vários (até 5),
-- cada um com o próprio celular, todos lançando no nome do mesmo perfil.
-- Cada Telegram (chat) continua pertencendo a um único perfil.
-- =====================================================================
do $$
declare c text;
begin
  for c in
    select con.conname
      from pg_constraint con
     where con.conrelid = 'public.telegram_vinculos'::regclass
       and con.contype = 'u'
       and (select array_agg(a.attname::text) from pg_attribute a where a.attrelid = con.conrelid and a.attnum = any (con.conkey)) = array['usuario_id']
  loop
    execute format('alter table public.telegram_vinculos drop constraint %I', c);
  end loop;
end $$;

create index if not exists telegram_vinculos_usuario on telegram_vinculos (usuario_id);
