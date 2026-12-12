-- =====================================================================
-- Radial Vet — estrutura inicial do banco (V1)
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- =====================================================================

-- ---------- Configurações gerais (uma linha só) ----------
create table if not exists configuracoes (
  id              int primary key default 1 check (id = 1),
  empresa_nome    text not null default 'Radial Vet',
  empresa_cnpj    text,
  empresa_telefone text,
  empresa_email   text,
  -- Tabela de preços padrão
  preco_1         numeric(10,2) not null default 125,
  preco_2         numeric(10,2) not null default 175,
  preco_3         numeric(10,2) not null default 225,
  preco_extra     numeric(10,2) not null default 50,   -- por projeção a partir da 4ª
  preco_ecg       numeric(10,2) not null default 110,
  multiplicador_plantao numeric(4,2) not null default 2, -- plantão = dobro
  -- Laudos e financeiro
  valor_laudo_padrao numeric(10,2) not null default 40,
  aliquota_imposto   numeric(5,2) not null default 0,   -- % (definir com o contador)
  dia_vencimento     int not null default 15,
  atualizado_em   timestamptz not null default now()
);
insert into configuracoes (id) values (1) on conflict do nothing;

-- ---------- Perfis de usuário (ligados ao login do Supabase) ----------
create table if not exists perfis (
  id         uuid primary key references auth.users(id) on delete cascade,
  nome       text not null default '',
  email      text,
  papel      text not null default 'funcionario' check (papel in ('admin','funcionario')),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

-- Números de WhatsApp autorizados a lançar atendimentos (usado na V3)
create table if not exists whatsapp_autorizados (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references perfis(id) on delete cascade,
  numero     text not null unique,  -- formato: 5531999999999
  criado_em  timestamptz not null default now()
);

-- Cria o perfil automaticamente quando um usuário é criado no Supabase.
-- O primeiro usuário vira admin.
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, email, nome, papel)
  values (
    new.id, new.email, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
    case when (select count(*) from perfis) = 0 then 'admin' else 'funcionario' end
  );
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
for each row execute function public.criar_perfil();

-- Usuário logado e ativo?
create or replace function public.eh_membro()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo);
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo and papel = 'admin');
$$;

-- ---------- Clínicas ----------
create table if not exists clinicas (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  tipo         text not null default 'clinica' check (tipo in ('clinica','domiciliar')),
  cnpj         text,
  endereco     text,
  responsavel  text,
  telefone     text,
  email        text,
  observacoes  text,
  ativo        boolean not null default true,
  -- Tabela especial: deixe vazio (null) para usar a tabela padrão
  preco_1      numeric(10,2),
  preco_2      numeric(10,2),
  preco_3      numeric(10,2),
  preco_extra  numeric(10,2),
  preco_ecg    numeric(10,2),
  criado_em    timestamptz not null default now()
);
create unique index if not exists clinicas_nome_unico on clinicas (lower(nome));

-- ---------- Laudistas ----------
create table if not exists laudistas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  telefone    text,
  email       text,
  valor_laudo numeric(10,2) not null default 40,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);
create unique index if not exists laudistas_nome_unico on laudistas (lower(nome));

-- ---------- Atendimentos ----------
create table if not exists atendimentos (
  id              uuid primary key default gen_random_uuid(),
  data            date not null default current_date,
  hora            time,
  clinica_id      uuid not null references clinicas(id),
  -- Animal e tutor
  animal_nome     text not null,
  especie         text,
  raca            text,
  idade           text,
  tutor_nome      text,
  tutor_telefone  text,
  veterinario_solicitante text,
  -- Exame
  tipo_exame      text not null default 'raio_x' check (tipo_exame in ('raio_x','ecg')),
  regiao          text,           -- tórax, abdômen, membros...
  projecoes       int not null default 0 check (projecoes >= 0),
  plantao         boolean not null default false,
  plano           boolean not null default false, -- reservado (plano ainda não atendido)
  -- Valores (gravados no momento do lançamento)
  valor           numeric(10,2) not null default 0,
  valor_ajustado  boolean not null default false,
  motivo_ajuste   text,
  -- Laudo
  laudista_id     uuid references laudistas(id),
  valor_laudo     numeric(10,2) not null default 0,
  laudo_status    text not null default 'pendente' check (laudo_status in ('pendente','enviado')),
  laudo_data      date,
  -- Cobrança
  status_cobranca text not null default 'aberto'
                  check (status_cobranca in ('aberto','fechado','nf_emitida','pago')),
  observacoes     text,
  origem          text not null default 'sistema' check (origem in ('sistema','whatsapp','email','importacao')),
  -- Auditoria
  criado_por      uuid references perfis(id) default auth.uid(),
  criado_em       timestamptz not null default now(),
  atualizado_por  uuid references perfis(id),
  atualizado_em   timestamptz not null default now()
);
create index if not exists atendimentos_data on atendimentos (data desc);
create index if not exists atendimentos_clinica on atendimentos (clinica_id, data);
create index if not exists atendimentos_laudista on atendimentos (laudista_id, data);

create or replace function public.marcar_atualizacao()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;

drop trigger if exists atendimentos_atualizacao on atendimentos;
create trigger atendimentos_atualizacao before update on atendimentos
for each row execute function public.marcar_atualizacao();

-- ---------- Segurança (RLS): só usuários cadastrados e ativos acessam ----------
alter table configuracoes        enable row level security;
alter table perfis               enable row level security;
alter table whatsapp_autorizados enable row level security;
alter table clinicas             enable row level security;
alter table laudistas            enable row level security;
alter table atendimentos         enable row level security;

drop policy if exists membros_leem on configuracoes;
create policy membros_leem on configuracoes for select using (eh_membro());
drop policy if exists admin_altera on configuracoes;
create policy admin_altera on configuracoes for update using (eh_admin());

drop policy if exists membros_leem on perfis;
create policy membros_leem on perfis for select using (eh_membro());
drop policy if exists admin_altera on perfis;
create policy admin_altera on perfis for update using (eh_admin() or id = auth.uid());

drop policy if exists membros_tudo on whatsapp_autorizados;
create policy membros_tudo on whatsapp_autorizados for all using (eh_admin() or usuario_id = auth.uid())
  with check (eh_admin() or usuario_id = auth.uid());

drop policy if exists membros_tudo on clinicas;
create policy membros_tudo on clinicas for all using (eh_membro()) with check (eh_membro());

drop policy if exists membros_tudo on laudistas;
create policy membros_tudo on laudistas for all using (eh_membro()) with check (eh_membro());

drop policy if exists membros_tudo on atendimentos;
create policy membros_tudo on atendimentos for all using (eh_membro()) with check (eh_membro());

-- ---------- Dados iniciais ----------
insert into laudistas (nome, valor_laudo) values
  ('Laudista Exemplo', 40)
on conflict do nothing;

insert into clinicas (nome, tipo) values
  ('Domiciliar', 'domiciliar'),
  ('Clínica Exemplo', 'clinica')
on conflict do nothing;
