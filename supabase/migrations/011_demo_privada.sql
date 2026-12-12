-- =====================================================================
-- Radial Vet — V2.9: demonstração PRIVADA para cada visitante
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- Pré-requisitos: migrações 001 a 010 já rodadas.
--
-- COMO FUNCIONA
--  * Cada visitante que clica em "Explorar demonstração" vira um usuário ANÔNIMO do Supabase.
--  * Os dados da demo ficam no schema "demo" (separado dos dados reais, que ficam em "public").
--  * Toda linha do schema demo tem um "dono" (o usuário anônimo) e só ele a enxerga (RLS).
--    Resultado: dois visitantes ao mesmo tempo nunca se atrapalham.
--  * demo.iniciar() apaga os dados DO VISITANTE e recria os dados fictícios (também é o "Reiniciar").
--  * Demos de visitantes com mais de 7 dias são apagadas sozinhas (quando alguém inicia uma nova).
--
-- DEPOIS DE RODAR, no painel do Supabase:
--  1. Authentication > Sign In / Providers > ligar "Allow anonymous sign-ins".
--  2. Project Settings > API (ou Data API) > "Exposed schemas": adicionar  demo
--
-- ATENÇÃO: este arquivo recria o schema demo do zero (drop ... cascade). Rodar de novo apaga as demos em andamento.
-- Os dados reais (schema public) só são mexidos nos 3 ajustes de segurança da PARTE 1.
-- =====================================================================

-- =====================================================================
-- PARTE 1 — Segurança dos dados REAIS: usuário anônimo nunca vira "membro"
-- =====================================================================

-- 1a) O gatilho que cria perfil para todo usuário novo passa a ignorar anônimos
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_anonymous then return new; end if;   -- visitante da demo: sem perfil nos dados reais
  insert into perfis (id, email, nome, papel)
  values (
    new.id, new.email, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
    case when (select count(*) from perfis) = 0 then 'admin' else 'funcionario' end
  );
  return new;
end $$;

-- 1b) A função que "conserta" perfil faltando também ignora anônimos
create or replace function public.garantir_perfil()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, email, nome, papel)
  select u.id, u.email, split_part(u.email, '@', 1), 'funcionario'
  from auth.users u
  where u.id = auth.uid() and not u.is_anonymous
  on conflict (id) do nothing;
end $$;

-- 1c) Defesa extra: mesmo que um anônimo tivesse perfil, as regras de segurança o recusam
create or replace function public.eh_membro()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo)
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo and papel = 'admin')
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- =====================================================================
-- PARTE 2 — Schema demo: mesmas tabelas, com "dono"
-- =====================================================================
drop schema if exists demo cascade;
create schema demo;

-- Estrutura copiada de public (colunas, valores padrão e CHECKs), para nunca ficar diferente do sistema real.
create table demo.perfis                (like public.perfis                including defaults including constraints);
create table demo.configuracoes         (like public.configuracoes         including defaults including constraints);
create table demo.clinicas              (like public.clinicas              including defaults including constraints);
create table demo.laudistas             (like public.laudistas             including defaults including constraints);
create table demo.atendimentos          (like public.atendimentos          including defaults including constraints);
create table demo.fechamentos           (like public.fechamentos           including defaults including constraints);
create table demo.fechamentos_laudista  (like public.fechamentos_laudista  including defaults including constraints);
create table demo.despesas              (like public.despesas              including defaults including constraints);
create table demo.categorias_despesa    (like public.categorias_despesa    including defaults including constraints);
create table demo.regioes               (like public.regioes               including defaults including constraints);
create table demo.whatsapp_autorizados  (like public.whatsapp_autorizados  including defaults including constraints);
create table demo.empresa_logo          (like public.empresa_logo          including defaults including constraints);

-- Coluna "dono" em todas (perfis usa o próprio id, que é o usuário)
do $$
declare t text;
begin
  foreach t in array array['configuracoes','clinicas','laudistas','atendimentos','fechamentos','fechamentos_laudista',
                           'despesas','categorias_despesa','regioes','whatsapp_autorizados','empresa_logo'] loop
    execute format('alter table demo.%I add column dono uuid not null default auth.uid() references auth.users(id) on delete cascade', t);
  end loop;
end $$;

-- Chaves primárias
alter table demo.perfis add primary key (id);
alter table demo.perfis add foreign key (id) references auth.users(id) on delete cascade;
alter table demo.configuracoes add primary key (dono);
alter table demo.empresa_logo add primary key (dono);
alter table demo.clinicas add primary key (id);
alter table demo.laudistas add primary key (id);
alter table demo.atendimentos add primary key (id);
alter table demo.fechamentos add primary key (id);
alter table demo.fechamentos_laudista add primary key (id);
alter table demo.despesas add primary key (id);
alter table demo.categorias_despesa add primary key (id);
alter table demo.regioes add primary key (id);
alter table demo.whatsapp_autorizados add primary key (id);

-- Unicidade (por visitante)
create unique index on demo.clinicas (dono, lower(nome));
create unique index on demo.laudistas (dono, lower(nome));
create unique index on demo.regioes (dono, lower(nome));
create unique index on demo.categorias_despesa (dono, lower(nome));
create unique index on demo.whatsapp_autorizados (dono, numero);
alter table demo.fechamentos add unique (clinica_id, mes);
alter table demo.fechamentos_laudista add unique (laudista_id, mes);

-- Relações (o sistema busca "atendimento com clínica e laudista" e precisa delas)
alter table demo.atendimentos add foreign key (clinica_id) references demo.clinicas(id);
alter table demo.atendimentos add foreign key (laudista_id) references demo.laudistas(id);
alter table demo.atendimentos add foreign key (fechamento_id) references demo.fechamentos(id) on delete set null;
alter table demo.atendimentos add foreign key (criado_por) references demo.perfis(id);
alter table demo.atendimentos add foreign key (atualizado_por) references demo.perfis(id);
alter table demo.fechamentos add foreign key (clinica_id) references demo.clinicas(id);
alter table demo.fechamentos add foreign key (criado_por) references demo.perfis(id);
alter table demo.fechamentos_laudista add foreign key (laudista_id) references demo.laudistas(id) on delete cascade;
alter table demo.despesas add foreign key (criado_por) references demo.perfis(id);
alter table demo.whatsapp_autorizados add foreign key (usuario_id) references demo.perfis(id) on delete cascade;

create index on demo.atendimentos (dono, data desc);
create index on demo.atendimentos (clinica_id, data);
create index on demo.atendimentos (fechamento_id);
create index on demo.despesas (dono, data);

-- =====================================================================
-- PARTE 3 — Funções e gatilhos (cópias das do sistema real, apontando para demo)
-- =====================================================================
create function demo.marcar_atualizacao() returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end $$;
create trigger atendimentos_atualizacao before update on demo.atendimentos
for each row execute function demo.marcar_atualizacao();

create function demo.sincronizar_cobranca() returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      update demo.atendimentos
         set status_cobranca = case new.status when 'nf_emitida' then 'nf_emitida' when 'pago' then 'pago' else 'fechado' end
       where fechamento_id = new.id;
    end if;
  end if;
  return new;
end $$;
create trigger fechamentos_sincroniza before insert or update on demo.fechamentos
for each row execute function demo.sincronizar_cobranca();

create function demo.reabrir_atendimentos() returns trigger language plpgsql as $$
begin
  update demo.atendimentos set status_cobranca = 'aberto', fechamento_id = null where fechamento_id = old.id;
  return old;
end $$;
create trigger fechamentos_reabre before delete on demo.fechamentos
for each row execute function demo.reabrir_atendimentos();

create function demo.criar_fechamento(p_clinica uuid, p_mes text) returns uuid language plpgsql as $$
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
     set fechamento_id = v_id, status_cobranca = 'fechado'
   where dono = auth.uid() and clinica_id = p_clinica
     and data >= v_inicio and data < (v_inicio + interval '1 month')
     and fechamento_id is null;
  return v_id;
end $$;

create function demo.incluir_novos_atendimentos(p_fechamento uuid) returns int language plpgsql as $$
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
         status_cobranca = case v_fech.status when 'nf_emitida' then 'nf_emitida' when 'pago' then 'pago' else 'fechado' end
   where dono = auth.uid() and clinica_id = v_fech.clinica_id
     and data >= v_inicio and data < (v_inicio + interval '1 month')
     and fechamento_id is null;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end $$;

-- O sistema chama esta quando o perfil não existe; na demo o visitante é administrador da própria demo
create function demo.garantir_perfil() returns void language plpgsql as $$
begin
  insert into demo.perfis (id, email, nome, papel) values (auth.uid(), null, 'Visitante', 'admin') on conflict (id) do nothing;
end $$;

-- Apaga demos abandonadas: usuários anônimos com mais de 7 dias (as linhas somem junto, por "on delete cascade")
create function demo.limpar_antigos() returns void language sql security definer set search_path = public, auth as $$
  delete from auth.users where is_anonymous and created_at < now() - interval '7 days';
$$;

-- =====================================================================
-- PARTE 4 — Segurança do schema demo: cada visitante só enxerga o que é dele
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['configuracoes','clinicas','laudistas','atendimentos','fechamentos','fechamentos_laudista',
                           'despesas','categorias_despesa','regioes','whatsapp_autorizados','empresa_logo'] loop
    execute format('alter table demo.%I enable row level security', t);
    execute format('create policy so_o_dono on demo.%I for all to authenticated using (dono = auth.uid()) with check (dono = auth.uid())', t);
  end loop;
end $$;
alter table demo.perfis enable row level security;
create policy so_o_dono on demo.perfis for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant usage on schema demo to authenticated;
grant select, insert, update, delete on all tables in schema demo to authenticated;

-- =====================================================================
-- PARTE 5 — Dados fictícios (também é o "Reiniciar demonstração")
-- Atendimentos dos últimos 3 meses, sempre relativos a HOJE (a demo nunca fica velha).
-- Todos os nomes são inventados.
-- =====================================================================
create function demo.iniciar() returns void language plpgsql as $$
declare
  v uuid := auth.uid();
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  m0 date := date_trunc('month', hoje)::date;
  m1 date := (date_trunc('month', hoje) - interval '1 month')::date;
  m2 date := (date_trunc('month', hoje) - interval '2 months')::date;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid; c6 uuid;
  l1 uuid; l2 uuid; l3 uuid;
  cl uuid[]; la uuid[];
  i int; k int; ln int; proj int; dia int; dia_max int; base numeric;
  mi date; data_at date; tipo text; plant boolean; st text; vl numeric; fid uuid; n int;
  nomes text[] := array['Thor','Mel','Luna','Bob','Nina','Fred','Pipoca','Max','Lola','Belinha','Simba','Mia','Zeca','Amora','Toby','Princesa'];
  racas text[] := array['Golden Retriever','SRD','Shih Tzu','Labrador','Siamês','Poodle','Bulldog Francês','Yorkshire'];
  especies text[] := array['Cachorro','Gato','Cachorro','Cachorro','Gato','Cachorro','Cachorro','Cachorro'];
  idades text[] := array['2 anos','5 anos','8 meses','10 anos','3 anos','12 anos','1 ano','7 anos'];
  tutores text[] := array['Ana Lima','Carlos Souza','Fernanda Alves','Rodrigo Melo','Juliana Costa','Paulo Ribeiro','Marta Gomes','Lucas Pereira'];
  vets text[] := array['Dra. Paula Reis','Dr. Rafael Costa','Dra. Helena Dias','Dr. Tiago Nunes'];
  regs text[] := array['Tórax','Abdômen','Membros posteriores','Coluna','Pelve','Crânio','Membros anteriores'];
  serie uuid := gen_random_uuid();
begin
  if v is null then raise exception 'Entre na demonstração primeiro.'; end if;
  perform demo.limpar_antigos();

  -- Apaga o que ESTE visitante tinha (sempre filtrando pelo dono)
  delete from demo.atendimentos where dono = v;
  delete from demo.fechamentos_laudista where dono = v;
  delete from demo.fechamentos where dono = v;
  delete from demo.despesas where dono = v;
  delete from demo.categorias_despesa where dono = v;
  delete from demo.regioes where dono = v;
  delete from demo.whatsapp_autorizados where dono = v;
  delete from demo.clinicas where dono = v;
  delete from demo.laudistas where dono = v;
  delete from demo.configuracoes where dono = v;
  delete from demo.empresa_logo where dono = v;

  insert into demo.perfis (id, email, nome, papel, ativo) values (v, null, 'Visitante da demonstração', 'admin', true)
  on conflict (id) do update set nome = excluded.nome, papel = 'admin', ativo = true;

  insert into demo.configuracoes (dono, empresa_nome, empresa_cnpj, empresa_telefone, empresa_email, chave_pix,
                                  aliquota_imposto, imposto_modo, simples_anexo, pro_labore, faturamento_mensal_anterior)
  values (v, 'Radial Vet (demonstração)', '00.000.000/0001-00', '(31) 99999-0000', 'contato@demo.exemplo',
          'demo@radialvet.exemplo', 6, 'simples', '3', 3000, 9000);

  -- Clínicas (a 3ª tem tabela de preço especial; a 6ª é o atendimento domiciliar, pago por exame)
  insert into demo.clinicas (nome, tipo, responsavel, telefone, condicao_pagamento, dono) values ('Clínica Vida Animal', 'clinica', 'Dra. Renata', '(31) 3333-0001', 'Boleto no fim do mês', v) returning id into c1;
  insert into demo.clinicas (nome, tipo, responsavel, telefone, condicao_pagamento, dono) values ('PetCare Centro', 'clinica', 'Dr. Marcos', '(31) 3333-0002', 'Fecha dia 25, paga até o dia 15', v) returning id into c2;
  insert into demo.clinicas (nome, tipo, responsavel, telefone, condicao_pagamento, preco_1, preco_2, preco_3, preco_extra, preco_ecg, dono)
    values ('Amigo Fiel Veterinária', 'clinica', 'Dra. Sandra', '(31) 3333-0003', 'Pix após o fechamento', 120, 170, 220, 50, 110, v) returning id into c3;
  insert into demo.clinicas (nome, tipo, responsavel, telefone, condicao_pagamento, dono) values ('Hospital Vet Sul', 'clinica', 'Dr. Eduardo', '(31) 3333-0004', 'Boleto no fim do mês', v) returning id into c4;
  insert into demo.clinicas (nome, tipo, responsavel, telefone, condicao_pagamento, dono) values ('Vet Norte', 'clinica', 'Dra. Patrícia', '(31) 3333-0005', 'Pix após o fechamento', v) returning id into c5;
  insert into demo.clinicas (nome, tipo, condicao_pagamento, dono) values ('Atendimento domiciliar', 'domiciliar', 'Pix a cada exame', v) returning id into c6;
  cl := array[c1, c2, c3, c4, c5, c6];

  insert into demo.laudistas (nome, valor_laudo, autonomo, telefone, dono) values ('Dra. Marina Souza', 40, true, '(31) 98888-0001', v) returning id into l1;
  insert into demo.laudistas (nome, valor_laudo, autonomo, empresa, telefone, dono) values ('Dr. Bruno Lima', 45, false, 'Lima Diagnósticos', '(31) 98888-0002', v) returning id into l2;
  insert into demo.laudistas (nome, valor_laudo, autonomo, telefone, dono) values ('Dra. Carla Mendes', 40, true, '(31) 98888-0003', v) returning id into l3;
  la := array[l1, l2, l3];

  -- 42 atendimentos: 13 no 1º mês, 15 no 2º e 14 no mês atual (nunca no futuro)
  for i in 1..42 loop
    mi := case when i <= 13 then m2 when i <= 28 then m1 else m0 end;
    dia_max := case when mi = m0 then greatest(extract(day from hoje)::int, 1) else 28 end;
    dia := 1 + ((i * 7) % dia_max);
    data_at := mi + (dia - 1);
    k := 1 + (i % 6);
    ln := 1 + (i % 3);
    tipo := case when i % 7 = 0 then 'ecg' else 'raio_x' end;
    proj := case when tipo = 'ecg' then 0 else 1 + (i % 4) end;
    plant := (i % 9 = 0);
    if tipo = 'ecg' then base := 110;
    elsif k = 3 then base := case proj when 1 then 120 when 2 then 170 else 220 + 50 * (proj - 3) end;
    else base := case proj when 1 then 125 when 2 then 175 else 225 + 50 * (proj - 3) end;
    end if;
    if plant then base := base * 2; end if;
    vl := case when ln = 2 then 45 else 40 end;
    st := case when data_at > hoje - 3 then 'pendente' else 'enviado' end;

    insert into demo.atendimentos (
      data, hora, clinica_id, animal_nome, especie, raca, idade, peso_kg, tutor_nome, veterinario_solicitante,
      tipo_exame, regiao, projecoes, plantao, valor, laudista_id, valor_laudo, laudo_status, laudo_data, dono
    ) values (
      data_at, make_time(8 + (i % 10), (i * 13) % 60, 0), cl[k],
      nomes[1 + (i % array_length(nomes, 1))],
      especies[1 + (i % array_length(racas, 1))], racas[1 + (i % array_length(racas, 1))],
      idades[1 + (i % array_length(idades, 1))], round((3 + ((i * 37) % 300) / 10.0)::numeric, 1),
      tutores[1 + (i % array_length(tutores, 1))], vets[1 + (i % array_length(vets, 1))],
      tipo, case when tipo = 'raio_x' then regs[1 + (i % array_length(regs, 1))] end, proj, plant, base,
      la[ln], vl, st, case when st = 'enviado' then least(data_at + 1, hoje) end, v
    );
  end loop;

  -- Mês mais antigo: todas as clínicas (menos o domiciliar) fechadas e PAGAS
  for i in 1..5 loop
    select count(*) into n from demo.atendimentos where dono = v and clinica_id = cl[i] and data >= m2 and data < m1;
    if n > 0 then
      fid := demo.criar_fechamento(cl[i], to_char(m2, 'YYYY-MM'));
      update demo.fechamentos
         set status = 'pago', numero_nf = (1000 + i)::text, data_envio_nf = m1 + 2, data_pagamento = m1 + 9 + i,
             valor_pago = (select sum(valor) from demo.atendimentos where fechamento_id = fid)
       where id = fid;
    end if;
  end loop;

  -- Mês passado: situações variadas (pago, NF vencida, NF no prazo, enviado, rascunho)
  for i in 1..5 loop
    select count(*) into n from demo.atendimentos where dono = v and clinica_id = cl[i] and data >= m1 and data < m0;
    if n > 0 then
      fid := demo.criar_fechamento(cl[i], to_char(m1, 'YYYY-MM'));
      if i = 1 then
        update demo.fechamentos set status = 'pago', numero_nf = '2001', data_envio_nf = m1 + 27, data_pagamento = least(hoje, m0 + 4),
               valor_pago = (select sum(valor) from demo.atendimentos where fechamento_id = fid) where id = fid;
      elsif i = 2 then
        update demo.fechamentos set status = 'nf_emitida', numero_nf = '2002', data_envio_nf = m1 + 27, data_vencimento = hoje - 6 where id = fid;
      elsif i = 3 then
        update demo.fechamentos set status = 'nf_emitida', numero_nf = '2003', data_envio_nf = m1 + 27 where id = fid;
      elsif i = 4 then
        update demo.fechamentos set status = 'enviado' where id = fid;
      end if;
    end if;
  end loop;

  -- Domiciliar: paga na hora. Os mais recentes ficam em aberto para aparecerem em "quem ainda deve"
  update demo.atendimentos set status_cobranca = 'pago', data_pagamento = data
   where dono = v and clinica_id = c6 and fechamento_id is null and data < hoje - 4;

  -- Repasse aos laudistas: o mais antigo pago, o do mês passado só fechado (2 laudistas)
  insert into demo.fechamentos_laudista (laudista_id, mes, qtd, total, pago, data_pagamento, dono)
  select laudista_id, to_char(m2, 'YYYY-MM'), count(*), sum(valor_laudo), true, m1 + 10, v
    from demo.atendimentos where dono = v and laudista_id is not null and data >= m2 and data < m1 group by laudista_id;
  insert into demo.fechamentos_laudista (laudista_id, mes, qtd, total, pago, dono)
  select laudista_id, to_char(m1, 'YYYY-MM'), count(*), sum(valor_laudo), false, v
    from demo.atendimentos where dono = v and laudista_id in (l1, l2) and data >= m1 and data < m0 group by laudista_id;

  -- Despesas: parcela mensal da máquina (4 parcelas) e gastos pontuais
  insert into demo.despesas (data, categoria, descricao, valor, serie_id, pago, dono)
  select (m2 + (g * interval '1 month'))::date + 9, 'Financiamento de máquina', 'Parcela da máquina de raio-x', 650, serie, g <= 1, v
    from generate_series(0, 3) g;
  insert into demo.despesas (data, categoria, descricao, valor, pago, dono) values
    (m2 + 4,  'Combustível',         'Abastecimento do carro', 380,  true,  v),
    (m1 + 3,  'Combustível',         'Abastecimento do carro', 420,  true,  v),
    (least(m0 + 2, hoje), 'Combustível', 'Abastecimento do carro', 310, true, v),
    (m2 + 12, 'Material e insumos',  'Gel e insumos',           140, true,  v),
    (m1 + 15, 'Manutenção do carro', 'Revisão e troca de óleo', 280, true,  v),
    (least(m0 + 5, hoje), 'Material e insumos', 'Chapas e proteção', 120, false, v),
    (m1 + 20, 'Outros',              'Contador',                150, true,  v),
    (least(m0 + 6, hoje), 'Outros',  'Contador',                150, false, v);
end $$;

-- Funções do schema demo: só para quem está logado (inclui o visitante anônimo)
revoke all on all functions in schema demo from public, anon;
grant execute on all functions in schema demo to authenticated;

-- Avisa a API do Supabase que há tabelas e funções novas
notify pgrst, 'reload schema';
