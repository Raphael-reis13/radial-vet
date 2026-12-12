-- =====================================================================
-- Radial Vet — V2.9.1: cadastro fechado nos dados reais
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
--
-- POR QUE: o login anônimo da demo exige "Allow new users to sign up" ligado no Supabase.
-- Com isso ligado, qualquer pessoa poderia criar conta por e-mail chamando a API direto.
-- Antes: toda conta nova virava funcionário ATIVO (e leria os dados reais).
-- Agora: só o PRIMEIRO usuário (o dono) nasce ativo; os demais nascem INATIVOS
--        e só passam a ver dados depois que um administrador os ativar em Ajustes > Equipe.
-- =====================================================================

create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare primeiro boolean;
begin
  if new.is_anonymous then return new; end if;   -- visitante da demo: sem perfil nos dados reais
  primeiro := (select count(*) from perfis) = 0;
  insert into perfis (id, email, nome, papel, ativo)
  values (
    new.id, new.email, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
    case when primeiro then 'admin' else 'funcionario' end,
    primeiro                                      -- só o primeiro nasce ativo
  );
  return new;
end $$;

-- A função que "conserta" perfil faltando também cria inativo
create or replace function public.garantir_perfil()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, email, nome, papel, ativo)
  select u.id, u.email, split_part(u.email, '@', 1), 'funcionario', false
  from auth.users u
  where u.id = auth.uid() and not u.is_anonymous
  on conflict (id) do nothing;
end $$;
