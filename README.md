# Radial Vet — Sistema de Gestão de Atendimentos

Aplicação web para gerenciar o dia a dia de um serviço de **diagnóstico por imagem veterinário** (radiografia digital e eletrocardiograma volantes): registro de atendimentos, cálculo automático de valores, fechamento mensal por clínica, repasse a laudistas, controle financeiro e estimativa de impostos.

Projeto desenvolvido por **Raphael Reis** como projeto acadêmico e de portfólio, a partir de uma necessidade real: substituir o controle feito em planilhas Excel.

> Os dados reais (clínicas, laudistas, preços negociados, atendimentos) **não fazem parte deste repositório**. Ele traz apenas o código e um banco vazio com dados de exemplo.

---

## Funcionalidades

| Módulo | O que faz |
|---|---|
| **Login** | Acesso individual por e-mail e senha; cadastro público desligado; perfis *admin* e *funcionário*. |
| **Atendimentos** | Lançamento rápido (pensado para o celular), filtros acumulativos, edição, status de laudo e de cobrança. |
| **Preços** | Tabela padrão por nº de projeções, tabela especial por clínica, plantão em dobro, ajuste manual com motivo. O valor fica gravado no atendimento (mudar a tabela não altera o passado). |
| **Fechamento mensal** | Agrupa por clínica, gera **PDF** com a marca e **Excel**, controla o fluxo rascunho → enviado → conferido → NF emitida → pago. |
| **Laudistas** | Cadastro (autônomo ou empresa), valor de repasse por laudo, fechamento do mês com PDF/Excel. |
| **Financeiro** | Faturamento, repasses, despesas (com recorrência), contas a receber e lucro estimado. |
| **Impostos** | Estimativa do **Simples Nacional** (Anexos III e V, alíquota efetiva pela receita dos últimos 12 meses, Fator R, INSS do pró-labore). |
| **A receber** | Painel "quem ainda deve" por clínica, vencidos em destaque, marcar como pago em um clique, prévia de cobrança sem fechar o mês. |
| **Caixa** | Resultado do período (trabalho feito) separado do caixa (dinheiro que entrou e saiu pela data do pagamento). |
| **Relatórios** | Por período, clínica, laudista e tipo de exame, com exportação para Excel. |
| **WhatsApp (V3)** | Lançar atendimento por texto ou áudio, com extração por IA e confirmação antes de gravar. Código pronto; depende da liberação da API da Meta. |

---

## Tecnologias

**Front-end e servidor**
- [Next.js 16](https://nextjs.org/) (App Router, Server Components, Server Actions, `proxy.ts` no lugar do antigo `middleware`)
- [React 19](https://react.dev/) e [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS 4](https://tailwindcss.com/) com Turbopack

**Banco de dados, autenticação e arquivos**
- [Supabase](https://supabase.com/): PostgreSQL, Auth e Storage
- **Row Level Security (RLS)** em todas as tabelas: só usuários autenticados e ativos leem ou gravam
- Funções SQL e *triggers* (ex.: sincronizar a cobrança dos atendimentos com o fechamento, criar o perfil do primeiro usuário como admin)
- `@supabase/ssr` e `@supabase/supabase-js`

**Documentos**
- [`pdf-lib`](https://pdf-lib.js.org/): PDF de cobrança gerado no servidor
- [`exceljs`](https://github.com/exceljs/exceljs) (+ `jszip`): planilhas com fórmulas, filtros e logo

**Inteligência artificial (módulo WhatsApp)**
- [Anthropic SDK](https://docs.anthropic.com/) (Claude): extrai os campos do atendimento da mensagem
- OpenAI Whisper: transcrição de áudio
- [Zod](https://zod.dev/): validação dos dados extraídos

**Integrações**
- WhatsApp Business Cloud API (Meta): webhook com verificação de assinatura HMAC-SHA256

**Qualidade e publicação**
- Testes com o *test runner* nativo do Node (`node --test`): regras de preço, imposto, WhatsApp
- ESLint
- [Vercel](https://vercel.com/) (hospedagem) e GitHub Actions (rotina que mantém o Supabase gratuito ativo)

---

## Decisões de projeto

- **Valores gravados no registro:** preço do exame e repasse do laudista são copiados para o atendimento no momento do lançamento. Alterar tabelas depois não reescreve o histórico.
- **Segurança em camadas:** RLS no banco, validação também no servidor (não só no formulário), chave de serviço usada apenas em código de servidor, segredos só em variáveis de ambiente.
- **Paginação segura:** o Supabase corta consultas em 1000 linhas sem avisar; toda consulta que pode passar disso lê em blocos.
- **Desempenho:** login validado localmente (`getClaims`), uma consulta de perfil por requisição, `loading.tsx` nas telas pesadas.
- **Sem checkout próprio e sem emissor de nota fiscal:** por segurança e por exigirem certificado digital; a chave Pix aparece nos documentos e a nota é registrada à mão (integração com provedor de NFS-e fica como evolução).
- **Imposto como estimativa:** o cálculo do Simples Nacional é uma aproximação para acompanhamento, não substitui a guia do contador.

---

## Estrutura

```
src/
  app/(app)/        telas autenticadas (início, atendimentos, fechamentos, financeiro, despesas,
                    relatórios, clínicas, laudistas, ajustes, perfil)
  app/api/whatsapp/ webhook do WhatsApp
  components/       modal, seletores de mês/data, filtros, formulários com confirmação
  lib/              regras de negócio (preços, imposto, fechamento, PDF, Excel) e testes
  lib/whatsapp/     fluxo de conversa, extração por IA, transcrição, assinatura da Meta
  lib/supabase/     clientes do Supabase (navegador, servidor, admin)
supabase/migrations/  001 a 011: esquema do banco, políticas de segurança e funções
scripts/              simulador do WhatsApp para testar sem a Meta
```

---

## Como rodar

### 1. Requisitos
[Node.js](https://nodejs.org) (LTS), [Git](https://git-scm.com) e uma conta gratuita no [Supabase](https://supabase.com).

### 2. Banco de dados
1. Crie um projeto no Supabase (de preferência na região de São Paulo).
2. Em **SQL Editor**, rode **na ordem** os arquivos de `supabase/migrations/`: `001` até `011`.
3. Em **Authentication → Sign In / Providers → Email**, desligue *Allow new users to sign up*.
4. Em **Authentication → Users → Add user**, crie o primeiro usuário (marque *Auto Confirm User*). O primeiro usuário vira **administrador**.
5. Depois do login, em **Ajustes**, cadastre os dados da empresa e envie a **logo** (ela fica guardada no banco, só visível para usuários logados, e é usada no menu, nos PDFs e nos Excels).

### 3. Variáveis de ambiente
Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase → Project Settings → API). As demais variáveis só são necessárias para o módulo de WhatsApp.

> **Nunca** publique o `.env.local`. Ele está no `.gitignore`.

### 4. Rodar
```
npm install
npm run dev
```
Abra http://localhost:3000.

### Comandos
| Comando | Função |
|---|---|
| `npm run dev` | desenvolvimento |
| `npm test` | testes das regras de negócio |
| `npm run lint` | análise estática |
| `npm run build` | build de produção (confere se está pronto para publicar) |

---

## Demonstração privada
O botão **Explorar demonstração** (tela de login) cria um usuário anônimo do Supabase só para aquele visitante e carrega dados fictícios no schema `demo`. Cada visitante tem a própria cópia, protegida por RLS (`dono = auth.uid()`), então vários visitantes ao mesmo tempo não se atrapalham e nenhum alcança os dados reais. O botão "Reiniciar" devolve os dados ao padrão, e demos com mais de 7 dias são apagadas sozinhas. Para ligar: rodar a migração 011, ativar *Allow anonymous sign-ins* e adicionar `demo` em *Exposed schemas* no Supabase.

## Publicação
1. Repositório no GitHub.
2. Importar na Vercel, definir a região da função em São Paulo (`gru1`) e cadastrar as variáveis de ambiente.
3. O fluxo de GitHub Actions faz uma chamada periódica ao Supabase para o plano gratuito não pausar por inatividade.

---

## Licença e dados
Código publicado para fins acadêmicos e de portfólio. A marca Radial Vet e quaisquer dados de clientes pertencem aos seus titulares e não são distribuídos aqui.
