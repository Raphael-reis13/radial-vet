-- =====================================================================
-- Radial Vet — V3.3: dados bancários para o PDF de cobrança
-- Como usar: Supabase > SQL Editor > New query > colar este arquivo > Run
-- (pode rodar de novo sem problema). Rode ANTES de publicar a versão nova do sistema.
--
-- Guarda, em Configurações, os dados para pagamento por transferência bancária
-- (banco, agência, conta, titular, CNPJ...). O PDF de cobrança mostra esse texto no bloco
-- "Como pagar" quando a forma "Transferência bancária" for escolhida.
-- =====================================================================
alter table configuracoes add column if not exists dados_bancarios text;

-- Demonstração (schema demo), se existir
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'demo' and table_name = 'configuracoes') then
    execute 'alter table demo.configuracoes add column if not exists dados_bancarios text';
  end if;
end $$;
