import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { chaveNumero, mesmoNumero } from "./numero.ts";
import { assinaturaValida } from "./assinatura.ts";
import {
  acharPorNome, comandoLaudo, comandoPagamento, comandoPagarDespesa, comandoResumoClinica,
  comandoResumoDespesas, comandoSimples, comandoUltimos, confirmaCriarCategoria, dataFalada, detalhesPagamento, normalizar,
} from "./texto.ts";
import { camposFaltando, rascunhoVazio, textoConfirmacao } from "./rascunho.ts";
import {
  camposFaltandoDespesa, ehRascunhoDespesa, mesclarDespesa, rascunhoDespesaVazio,
  textoConfirmacaoDespesa, textoEditarDespesa,
} from "./rascunho-despesa.ts";
import { lerJsonExtracao } from "./esquema.ts";

test("número: com e sem o nono dígito são o mesmo (caso real da Meta)", () => {
  assert.ok(mesmoNumero("5531989155575", "553189155575"));
  assert.ok(mesmoNumero("+55 (31) 98915-5575", "553189155575"));
  assert.ok(!mesmoNumero("5531989155575", "5531989155576"));
  assert.ok(!mesmoNumero("5531989155575", "5511989155575"));
  assert.equal(chaveNumero(""), "");
});

test("assinatura da Meta: aceita a correta, rejeita a errada ou ausente", () => {
  const corpo = '{"a":1}';
  const ok = "sha256=" + createHmac("sha256", "segredo").update(corpo).digest("hex");
  assert.ok(assinaturaValida(corpo, ok, "segredo"));
  assert.ok(!assinaturaValida(corpo, ok, "outro"));
  assert.ok(!assinaturaValida(corpo + " ", ok, "segredo"));
  assert.ok(!assinaturaValida(corpo, null, "segredo"));
  assert.ok(!assinaturaValida(corpo, "sha256=abc", "segredo"));
  assert.ok(!assinaturaValida(corpo, ok, ""));
});

test("comandos simples", () => {
  assert.equal(comandoSimples("Sim!"), "sim");
  assert.equal(comandoSimples("NÃO"), "nao");
  assert.equal(comandoSimples("Resumo hoje"), "resumo_dia");
  assert.equal(comandoSimples("resumo mês"), "resumo_mes");
  assert.equal(comandoSimples("Vetcenter, Thor, 3 projeções"), null);
  assert.equal(normalizar("  Marina!! "), "marina");
});

test("comando de laudo enviado, por texto ou áudio transcrito", () => {
  assert.deepEqual(comandoLaudo("Enviei o laudo do atendimento 15"), { status: "enviado", numeros: [15] });
  assert.deepEqual(comandoLaudo("Enviei o laudo do atendimento 15."), { status: "enviado", numeros: [15] });
  assert.deepEqual(comandoLaudo("Mandei os laudos dos atendimentos 15, 16 e 17"), { status: "enviado", numeros: [15, 16, 17] });
  assert.deepEqual(comandoLaudo("laudo do atendimento número 8 enviado"), { status: "enviado", numeros: [8] });
  assert.deepEqual(comandoLaudo("laudo enviado 22"), { status: "enviado", numeros: [22] });
  assert.deepEqual(comandoLaudo("Laudo do atendimento 15 pendente"), { status: "pendente", numeros: [15] });
  // número que vem antes de outros números na frase: vale o que segue "atendimento"
  assert.deepEqual(comandoLaudo("Enviei o laudo do atendimento 15 às 14 horas"), { status: "enviado", numeros: [15] });
});

test("comando de laudo não confunde com lançamento de atendimento", () => {
  assert.equal(comandoLaudo("Vetcenter, Thor, 3 projeções, tórax, laudo Marina"), null);
  assert.equal(comandoLaudo("Vetcenter, Mel, gata, ECG, laudo enviado"), null);
  assert.equal(comandoLaudo("enviei o laudo"), null); // sem número
  assert.equal(comandoLaudo("atendimento 15"), null); // sem a palavra laudo
  assert.equal(comandoLaudo("laudo do atendimento 15"), null); // sem verbo de envio
});

test("datas faladas", () => {
  const hoje = "2026-12-20";
  assert.equal(dataFalada("hoje", hoje), "2026-12-20");
  assert.equal(dataFalada("ontem", hoje), "2026-12-19");
  assert.equal(dataFalada("anteontem", hoje), "2026-12-18");
  assert.equal(dataFalada("dia 10/12", hoje), "2026-12-10");
  assert.equal(dataFalada("em 5/11/2026", hoje), "2026-11-05");
  assert.equal(dataFalada("10/12/26", hoje), "2026-12-10");
  assert.equal(dataFalada("dia 10", hoje), "2026-12-10");
  assert.equal(dataFalada("dia 25", hoje), "2026-11-25"); // 25/12 ainda não chegou
  assert.equal(dataFalada("12 de novembro", hoje), "2026-11-12");
  assert.equal(dataFalada("31/02", hoje), null);
  assert.equal(dataFalada("sem data", hoje), null);
});

test("comando de pagamento por texto ou áudio", () => {
  const hoje = "2026-12-20";
  const contas = ["Nubank", "Itaú PJ"];
  assert.deepEqual(comandoPagamento("Atendimento 15 pago em Pix na conta Nubank dia 10/12", hoje, contas),
    { tipo: "pago", numeros: [15], forma: "Pix", data: "2026-12-10", conta: "Nubank" });
  assert.deepEqual(comandoPagamento("Atendimentos 15, 16 e 17 pagos no boleto hoje", hoje),
    { tipo: "pago", numeros: [15, 16, 17], forma: "Boleto", data: "2026-12-20", conta: null });
  assert.deepEqual(comandoPagamento("atendimento 8 pago cartão de crédito ontem conta Itaú PJ", hoje, contas),
    { tipo: "pago", numeros: [8], forma: "Cartão de crédito", data: "2026-12-19", conta: "Itaú PJ" });
  assert.deepEqual(comandoPagamento("atendimento 8 pago pix na conta Inter dia 3/12", hoje),
    { tipo: "pago", numeros: [8], forma: "Pix", data: "2026-12-03", conta: "Inter" });
  // faltando forma e data: devolve o que entendeu (quem chama pergunta o resto)
  assert.deepEqual(comandoPagamento("atendimento 15 pago", hoje),
    { tipo: "pago", numeros: [15], forma: null, data: null, conta: null });
  assert.deepEqual(comandoPagamento("atendimento 15 em aberto", hoje), { tipo: "aberto", numeros: [15] });
  assert.deepEqual(comandoPagamento("atendimento 15 não foi pago", hoje), { tipo: "aberto", numeros: [15] });
  // não confunde
  assert.equal(comandoPagamento("enviei o laudo do atendimento 15", hoje), null);
  assert.equal(comandoPagamento("Vetcenter, Thor, 3 projeções, pago em pix", hoje), null);
  assert.equal(comandoPagamento("pago em pix hoje", hoje), null); // sem número do atendimento
});

test("completar pagamento pendente com só o que faltava", () => {
  const hoje = "2026-12-20";
  assert.deepEqual(detalhesPagamento("Pix", hoje), { forma: "Pix", data: null, conta: null });
  assert.deepEqual(detalhesPagamento("hoje", hoje), { forma: null, data: "2026-12-20", conta: null });
  assert.deepEqual(detalhesPagamento("foi dia 10/12 na conta Nubank", hoje), { forma: null, data: "2026-12-10", conta: "Nubank" });
  assert.deepEqual(detalhesPagamento("Cartão de crédito", hoje), { forma: "Cartão de crédito", data: null, conta: null });
  assert.deepEqual(detalhesPagamento("bom dia", hoje), { forma: null, data: null, conta: null });
});

test("comando de resumo de clínica", () => {
  const clinicas = [{ id: "1", nome: "Vetcenter" }, { id: "2", nome: "AmiPets" }, { id: "3", nome: "Clínica Belo Horizonte" }];
  const hoje = "2026-12-20";
  assert.deepEqual(comandoResumoClinica("Quero ver um resumo da clínica AmiPets até a data atual", clinicas, hoje),
    { achado: { tipo: "ok", id: "2", nome: "AmiPets" }, mes: "2026-12" });
  assert.deepEqual(comandoResumoClinica("fechamento da Vetcenter mês passado", clinicas, hoje),
    { achado: { tipo: "ok", id: "1", nome: "Vetcenter" }, mes: "2026-11" });
  assert.deepEqual(comandoResumoClinica("cobrança da Vetcenter em outubro", clinicas, hoje),
    { achado: { tipo: "ok", id: "1", nome: "Vetcenter" }, mes: "2026-10" });
  assert.equal(comandoResumoClinica("resumo da clínica Xyz", clinicas, hoje)?.achado.tipo, "nenhum");
  assert.equal(comandoResumoClinica("Vetcenter, Thor, 3 projeções, tórax", clinicas, hoje), null);
  assert.equal(comandoResumoClinica("resumo hoje", clinicas, hoje), null);
});

test("achar cadastro pelo nome falado", () => {
  const clinicas = [{ id: "1", nome: "Vetcenter" }, { id: "2", nome: "Petlar" }, { id: "3", nome: "Clínica Belo Horizonte" }, { id: "4", nome: "Vetmed" }];
  assert.deepEqual(acharPorNome(clinicas, "vetcenter"), { tipo: "ok", id: "1", nome: "Vetcenter" });
  assert.deepEqual(acharPorNome(clinicas, "Vet Center"), { tipo: "ok", id: "1", nome: "Vetcenter" });
  assert.deepEqual(acharPorNome(clinicas, "belo horizonte"), { tipo: "ok", id: "3", nome: "Clínica Belo Horizonte" });
  assert.equal(acharPorNome(clinicas, "xyz").tipo, "nenhum");
  assert.equal(acharPorNome(clinicas, null).tipo, "nenhum");
  const amb = acharPorNome([{ id: "a", nome: "Vet Norte" }, { id: "b", nome: "Vet Sul" }], "vet");
  assert.equal(amb.tipo, "ambiguo");
});

test("rascunho: exige os mesmos campos da tela de novo atendimento", () => {
  const r = rascunhoVazio();
  assert.deepEqual(camposFaltando(r), ["clínica", "nome do animal", "espécie", "raça", "idade", "número de projeções", "região", "laudista"]);
  r.clinica_id = "1"; r.clinica_nome = "Vetcenter"; r.animal = "Thor"; r.projecoes = 3; r.tutor = "Douglas";
  assert.deepEqual(camposFaltando(r), ["espécie", "raça", "idade", "região", "laudista"]);
  r.especie = "Cão"; r.raca = "Poodle"; r.idade = "8 anos"; r.regiao = "Tórax"; r.laudista_id = "9"; r.laudista_nome = "Marina";
  assert.deepEqual(camposFaltando(r), []);
  const t = textoConfirmacao(r, 225, "2026-12-11");
  assert.match(t, /Vetcenter/);
  assert.match(t, /Poodle/);
  assert.match(t, /R\$\s?225,00/);
  assert.match(t, /SIM/);
  // ECG não exige projeções nem região
  r.tipo_exame = "ecg"; r.projecoes = null; r.regiao = null;
  assert.deepEqual(camposFaltando(r), []);
});

test("rascunho: pedido de complemento lista o que falta e as opções do cadastro", () => {
  const r = rascunhoVazio();
  r.clinica_dito = "Vetsul"; r.animal = "Thor"; r.tipo_exame = "ecg";
  const t = textoConfirmacao(r, null, "2026-12-11", { clinicas: ["Vetcenter", "Petlar"], laudistas: ["Marina"] });
  assert.match(t, /Ainda falta informar/);
  assert.match(t, /não encontrei "Vetsul"/);
  assert.match(t, /Clínicas cadastradas: Vetcenter, Petlar/);
  assert.match(t, /raça/);
  assert.doesNotMatch(t, /Responda \*SIM\*/);
});

test("comando editar", () => {
  assert.equal(comandoSimples("Editar"), "editar");
  assert.equal(comandoSimples("acrescentar"), "editar");
});

test("comandos de despesas e resumo de despesas", () => {
  const hoje = "2026-12-22";
  assert.equal(comandoSimples("/despesas"), "resumo_despesas");
  assert.equal(comandoSimples("despesas do mês"), "resumo_despesas");
  assert.deepEqual(comandoResumoDespesas("despesas mês passado", hoje), { mes: "2026-11" });
  assert.deepEqual(comandoResumoDespesas("despesas de outubro", hoje), { mes: "2026-10" });
  assert.deepEqual(comandoResumoDespesas("resumo de despesas", hoje), { mes: "2026-12" });
  // lançamento de despesa não deve virar pedido de resumo
  assert.equal(comandoResumoDespesas("despesa de 250 reais de combustível hoje", hoje), null);
  assert.equal(comandoResumoDespesas("despesa dia 31 de dezembro 500 contabilidade repetir 5 vezes", hoje), null);
  assert.ok(confirmaCriarCategoria("criar categoria"));
  assert.ok(confirmaCriarCategoria("pode criar"));
  assert.ok(!confirmaCriarCategoria("Combustível"));
});

test("rascunho de despesa: categoria existente, categoria nova com confirmação, repetição e situação", () => {
  const cats = ["Financiamento de máquina", "Combustível", "Manutenção do carro", "Material e insumos", "Outros"];
  const hoje = "2026-12-22";
  const base = rascunhoDespesaVazio();
  assert.ok(ehRascunhoDespesa(base));
  assert.deepEqual(camposFaltandoDespesa(base), ["descrição", "valor", "categoria"]);

  // Caso 1: categoria que ainda não existe -> pede confirmação e lista as disponíveis
  const ext1 = lerJsonExtracao(JSON.stringify({
    fala_de_despesa: true,
    data: "2026-12-31",
    despesa_valor: 500,
    despesa_categoria: "Contabilidade",
    despesa_descricao: "parcela 1 de contabilidade",
    despesa_repetir_meses: 5,
  }));
  assert.ok(ext1);
  const r1 = mesclarDespesa(base, ext1, cats);
  assert.equal(r1.categoria, null);
  assert.equal(r1.categoria_sugerida, "Contabilidade");
  assert.equal(r1.pago, false);
  assert.equal(r1.repetir_meses, 5);
  assert.equal(camposFaltandoDespesa(r1).length, 1);

  const txt1 = textoConfirmacaoDespesa(r1, hoje, cats);
  assert.match(txt1, /31\/12\/2026/);
  assert.match(txt1, /R\$\s?500,00/);
  assert.match(txt1, /6x no total/);
  assert.match(txt1, /Situação: A pagar/);
  assert.match(txt1, /Categorias disponíveis:/);
  assert.match(txt1, /Criar e usar "Contabilidade"/);
  assert.doesNotMatch(txt1, /Responda \*SIM\*/);

  // Caso 2: confirma a nova categoria e marca como paga
  const r2 = { ...r1, categoria: r1.categoria_sugerida, categoria_sugerida: null, categoria_nova: true, pago: true };
  assert.deepEqual(camposFaltandoDespesa(r2), []);
  const txt2 = textoConfirmacaoDespesa(r2, hoje, cats);
  assert.match(txt2, /Contabilidade _\(nova — será criada ao lançar\)_/);
  assert.match(txt2, /1ª parcela paga/);
  assert.match(txt2, /Responda \*SIM\*/);

  // Caso 3: categoria existente reconhecida direto
  const ext3 = lerJsonExtracao(JSON.stringify({
    fala_de_despesa: true,
    despesa_valor: 250,
    despesa_categoria: "combustivel",
    despesa_descricao: "abastecimento posto Shell",
    despesa_pago: true,
  }));
  assert.ok(ext3);
  const r3 = mesclarDespesa(rascunhoDespesaVazio(), ext3, cats);
  assert.equal(r3.categoria, "Combustível");
  assert.equal(r3.categoria_nova, false);
  assert.equal(r3.pago, true);
  assert.deepEqual(camposFaltandoDespesa(r3), []);
  assert.match(textoEditarDespesa(r3, hoje, cats), /O que quer mudar ou acrescentar/);
});

test("comando de últimos atendimentos e últimas despesas", () => {
  assert.deepEqual(comandoUltimos("me mande os 10 últimos atendimentos"), { alvo: "atendimentos", quantidade: 10, limitado: false });
  assert.deepEqual(comandoUltimos("15 últimos atendimentos"), { alvo: "atendimentos", quantidade: 15, limitado: false });
  assert.deepEqual(comandoUltimos("últimos atendimentos"), { alvo: "atendimentos", quantidade: 10, limitado: false });
  assert.deepEqual(comandoUltimos("últimas 12 despesas"), { alvo: "despesas", quantidade: 12, limitado: false });
  assert.deepEqual(comandoUltimos("me manda as últimas despesas"), { alvo: "despesas", quantidade: 10, limitado: false });
  assert.deepEqual(comandoUltimos("5 últimos gastos"), { alvo: "despesas", quantidade: 5, limitado: false });
  assert.deepEqual(comandoUltimos("últimos 50 atendimentos"), { alvo: "atendimentos", quantidade: 30, limitado: true });
  // não confunde
  assert.equal(comandoUltimos("despesas mês passado"), null);
  assert.equal(comandoUltimos("despesas último mês"), null);
  assert.equal(comandoUltimos("desfazer último atendimento"), null);
});

test("comando de marcar despesa como paga ou a pagar pelo número", () => {
  assert.deepEqual(comandoPagarDespesa("marcar como paga a despesa 5"), { pago: true, numeros: [5] });
  assert.deepEqual(comandoPagarDespesa("despesa 11 paga"), { pago: true, numeros: [11] });
  assert.deepEqual(comandoPagarDespesa("paguei as despesas 5, 6 e 7"), { pago: true, numeros: [5, 6, 7] });
  assert.deepEqual(comandoPagarDespesa("despesa número 8 quitada"), { pago: true, numeros: [8] });
  assert.deepEqual(comandoPagarDespesa("despesa 5 a pagar"), { pago: false, numeros: [5] });
  assert.deepEqual(comandoPagarDespesa("voltar a despesa 5 para pendente"), { pago: false, numeros: [5] });
  assert.deepEqual(comandoPagarDespesa("despesa 5 não paga"), { pago: false, numeros: [5] });
  // não confunde com lançamento de nova despesa
  assert.equal(comandoPagarDespesa("despesa 500 aluguel já paga"), null);
  assert.equal(comandoPagarDespesa("despesa de 250 reais combustível paga"), null);
  assert.equal(comandoPagarDespesa("despesa R$ 50 paga"), null);
  assert.equal(comandoPagarDespesa("despesa 120,50 paga"), null);
  assert.equal(comandoPagarDespesa("marcar despesa como paga"), null); // sem número
});
