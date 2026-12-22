/** Minúsculas, sem acento, sem pontuação nas pontas, espaços simples. */
export function normalizar(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type Comando = "sim" | "nao" | "editar" | "resumo_dia" | "resumo_mes" | "resumo_despesas" | "ajuda" | "desfazer" | null;

/** Comandos curtos que não precisam de IA. */
export function comandoSimples(texto: string): Comando {
  const n = normalizar(texto);
  if (["sim", "s", "ok", "confirmo", "confirmar", "confirma", "isso", "pode lancar", "lancar", "certo", "correto"].includes(n)) return "sim";
  if (["nao", "n", "cancelar", "cancela", "cancelado", "descartar", "esquece"].includes(n)) return "nao";
  if (["editar", "edita", "corrigir", "alterar", "mudar", "acrescentar", "adicionar"].includes(n)) return "editar";
  if (["resumo", "resumo hoje", "resumo dia", "resumo do dia", "hoje"].includes(n)) return "resumo_dia";
  if (["resumo mes", "resumo do mes", "resumo mensal", "mes"].includes(n)) return "resumo_mes";
  if (["despesas", "despesa", "resumo despesas", "resumo de despesas", "despesas mes", "despesas do mes"].includes(n)) return "resumo_despesas";
  if (["ajuda", "help", "menu", "oi", "ola", "start", "comecar"].includes(n)) return "ajuda";
  if (["desfazer", "desfaz", "desfazer ultimo", "apagar ultimo", "cancelar ultimo"].includes(n)) return "desfazer";
  return null;
}

/** Confirmação por texto para criar a nova categoria sugerida num rascunho de despesa. */
export function confirmaCriarCategoria(texto: string): boolean {
  const n = normalizar(texto);
  return ["criar", "criar categoria", "criar nova", "criar nova categoria", "pode criar", "nova categoria", "criar e usar"].includes(n);
}

/**
 * Pedido de resumo de despesas de um mês específico ("despesas mês passado", "despesas de outubro", "resumo de despesas em novembro").
 * Nunca confunde com lançamento de despesa (que traz valor/reais/descrição de gasto) nem com "últimas despesas".
 */
export function comandoResumoDespesas(texto: string, hoje: string): { mes: string } | null {
  const n = normalizar(texto);
  if (!/\bdespesas?\b/.test(n)) return null;
  if (/\b(ultimos?|ultimas?|recentes?)\b/.test(n)) return null;
  if (/\d/.test(n) || /\b(reais|real|valor|parcela|parcelas|repetir|paga|pago|pagas|paguei|gasto|combustivel|gasolina|manutencao)\b/.test(n)) return null;
  const [a, m] = hoje.split("-").map(Number);
  if (/\b(mes passado|ultimo mes|mes anterior)\b/.test(n)) {
    return { mes: m === 1 ? `${a - 1}-12` : `${a}-${dois(m - 1)}` };
  }
  const idx = MESES_FALADOS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(n));
  if (idx >= 0) {
    return { mes: `${idx + 1 > m ? a - 1 : a}-${dois(idx + 1)}` };
  }
  if (/\b(resumo|ver|mostrar|listar|total|quais|quanto|mes|atual)\b/.test(n)) {
    return { mes: hoje.slice(0, 7) };
  }
  return null;
}

export type ComandoUltimos = { alvo: "atendimentos" | "despesas"; quantidade: number; limitado: boolean };

/**
 * "Últimos 10 atendimentos", "me manda os 15 últimos atendimentos", "últimas 10 despesas", "5 últimas despesas", "últimos gastos".
 * Padrão: 10 itens; máximo: 30 (se pedir mais, limita a 30 e sinaliza `limitado: true`).
 */
export function comandoUltimos(texto: string): ComandoUltimos | null {
  const n = normalizar(texto);
  const temUltimo = /\b(ultimos?|ultimas?|recentes?)\b/.test(n);
  if (!temUltimo) return null;
  // evita confundir com "último mês" ou "desfazer último"
  if (/\b(ultimo mes|mes passado|desfazer|apagar|cancelar)\b/.test(n)) return null;

  const ehAtend = /\batendimentos?\b/.test(n);
  const ehDesp = /\b(despesas?|gastos?)\b/.test(n);
  if (!ehAtend && !ehDesp) return null;
  if (ehAtend && ehDesp) return null;
  // evita confundir com lançamento (valores em reais, projeções, etc.)
  if (/\b(reais|real|projecao|projecoes|chapa|chapas|tutor|laudista|plantao)\b/.test(n)) return null;

  const numMatch = n.match(/\b(\d{1,3})\b/);
  const pedido = numMatch ? Number(numMatch[1]) : 10;
  if (!Number.isSafeInteger(pedido) || pedido < 1) return null;
  const limitado = pedido > 30;
  const quantidade = Math.min(30, pedido);
  return { alvo: ehAtend ? "atendimentos" : "despesas", quantidade, limitado };
}

export type ComandoPagarDespesa = { pago: boolean; numeros: number[] };

const PALAVRAS_PAGAR_DESPESA = new Set([
  "despesa", "despesas", "numero", "numeros", "n", "no", "na", "nos", "nas",
  "a", "o", "as", "os", "de", "da", "do", "das", "dos", "e", "em", "para", "pra", "por", "favor",
  "como", "marcar", "marca", "marque", "colocar", "coloca", "mudar", "muda", "alterar", "altera",
  "paga", "pagas", "pago", "pagos", "paguei", "pagar", "pagamento", "quitada", "quitadas", "quitado", "quitei",
  "ja", "foi", "foram", "esta", "estao", "ta", "tao", "status", "situacao",
  "nao", "pendente", "pendentes", "aberto", "aberta", "voltar", "volta", "desfazer", "estornar",
]);

/**
 * "Marcar como paga a despesa 5", "despesa 5 paga", "despesas 5 e 6 pagas", "paguei a despesa 5",
 * ou "despesa 5 a pagar" / "despesa 5 não paga" / "despesa 5 pendente".
 * Aceita apenas frases desse comando (sem palavras de descrição de gasto nem valores com R$/centavos),
 * evitando confundir com lançamento de uma nova despesa (ex.: "despesa 500 aluguel paga").
 */
export function comandoPagarDespesa(texto: string): ComandoPagarDespesa | null {
  if (/r\$|\d+[.,]\d+/i.test(texto)) return null;
  const n = normalizar(texto);
  if (!/\bdespesas?\b/.test(n)) return null;

  const palavras = n.split(" ");
  if (palavras.some((p) => !/^\d+$/.test(p) && !PALAVRAS_PAGAR_DESPESA.has(p))) return null;

  const aPagar = /\b(a pagar|nao paga|nao pagas|nao pago|nao paguei|pendente|pendentes|em aberto|aberta|voltar|volta|desfazer pagamento|estornar)\b/.test(n);
  const paga = /\b(paga|pagas|pago|pagos|paguei|quitada|quitadas|quitado|quitei)\b/.test(n);
  if (!aPagar && !paga) return null;

  const lista = n.match(/\b(?:despesas?|numeros?|n)\s+(\d+(?:\s+(?:e\s+)?\d+)*)/);
  const bruto = lista ? lista[1] : (n.match(/\b\d+\b/g) ?? []).join(" ");
  const numeros = [...new Set((bruto.match(/\d+/g) ?? []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))];
  if (numeros.length === 0 || numeros.length > 20) return null;

  return { pago: !aPagar, numeros };
}

export type ComandoLaudo = { status: "enviado" | "pendente"; numeros: number[] };

/**
 * "Enviei o laudo do atendimento 15" / "laudos dos atendimentos 15 e 16 enviados" / "laudo do atendimento 15 pendente".
 * Precisa ter a palavra "laudo", um verbo de envio (ou "pendente") e o número do atendimento. Mensagem que parece
 * um novo atendimento (projeções, tutor, clínica...) nunca é tratada como comando de laudo.
 * Devolve null quando não é esse comando (aí a mensagem segue para a IA).
 */
export function comandoLaudo(texto: string): ComandoLaudo | null {
  const n = normalizar(texto);
  if (!/\blaudos?\b/.test(n)) return null;
  if (/\b(projecao|projecoes|chapa|chapas|tutor|clinica|ecg|raio|plantao|kg|anos|meses)\b/.test(n)) return null;

  const pendente = /\b(pendente|pendentes|voltar|volta|nao enviei|ainda nao)\b/.test(n);
  const enviado = /\b(enviei|enviado|enviada|enviados|enviadas|mandei|entreguei|mandado|mandada)\b/.test(n);
  if (!pendente && !enviado) return null;

  // números depois de "atendimento", "número", "nº" ou "OS"; sem essa palavra, todos os números da frase
  const lista = n.match(/\b(?:atendimentos?|numeros?|n|os)\s+(\d+(?:\s+(?:e\s+)?\d+)*)/);
  const bruto = lista ? lista[1] : (n.match(/\b\d+\b/g) ?? []).join(" ");
  const numeros = [...new Set((bruto.match(/\d+/g) ?? []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))];
  if (numeros.length === 0 || numeros.length > 20) return null;
  return { status: pendente ? "pendente" : "enviado", numeros };
}

const MESES_FALADOS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dois = (n: number) => String(n).padStart(2, "0");

/** Soma (ou subtrai) dias a uma data AAAA-MM-DD. */
function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Formas de pagamento reconhecidas na fala (devolve o nome como fica no sistema). */
export function formaFalada(n: string): string | null {
  if (/\bpix\b/.test(n)) return "Pix";
  if (/\bboleto\b/.test(n)) return "Boleto";
  if (/\bcredito\b/.test(n)) return "Cartão de crédito";
  if (/\bdebito\b/.test(n)) return "Cartão de débito";
  if (/\b(dinheiro|especie)\b/.test(n)) return "Dinheiro";
  if (/\b(transferencia|ted|doc)\b/.test(n)) return "Transferência";
  return null;
}

/**
 * Data falada ou escrita: hoje, ontem, anteontem, "10/12", "10/12/2026", "dia 10", "10 de dezembro".
 * Devolve AAAA-MM-DD ou null. Dia sem mês vale para o mês atual (ou o anterior, se ainda não chegou).
 */
export function dataFalada(texto: string, hoje: string): string | null {
  const t = texto.toLowerCase();
  const n = normalizar(texto);
  if (/\banteontem\b/.test(n)) return somarDias(hoje, -2);
  if (/\bontem\b/.test(n)) return somarDias(hoje, -1);
  if (/\bhoje\b/.test(n)) return hoje;

  const anoHoje = Number(hoje.slice(0, 4));
  const valida = (a: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(a, m - 1, d));
    return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${a}-${dois(m)}-${dois(d)}` : null;
  };
  const num = t.match(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})(?:\s*[\/.-]\s*(\d{2,4}))?\b/);
  if (num) {
    let ano = num[3] ? Number(num[3]) : anoHoje;
    if (ano < 100) ano += 2000;
    const r = valida(ano, Number(num[2]), Number(num[1]));
    // sem ano e no futuro: foi no ano passado
    return r && !num[3] && r > hoje ? valida(ano - 1, Number(num[2]), Number(num[1])) : r;
  }
  const ext = n.match(new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+)?(${MESES_FALADOS.join("|")})(?:\\s+(?:de\\s+)?(\\d{4}))?\\b`));
  if (ext) {
    const m = MESES_FALADOS.indexOf(ext[2]) + 1;
    const ano = ext[3] ? Number(ext[3]) : anoHoje;
    const r = valida(ano, m, Number(ext[1]));
    return r && !ext[3] && r > hoje ? valida(ano - 1, m, Number(ext[1])) : r;
  }
  const dia = n.match(/\bdia (\d{1,2})\b/);
  if (dia) {
    const [a, m] = hoje.split("-").map(Number);
    const r = valida(a, m, Number(dia[1]));
    if (r && r <= hoje) return r;
    return m === 1 ? valida(a - 1, 12, Number(dia[1])) : valida(a, m - 1, Number(dia[1]));
  }
  return null;
}

/** Números de atendimento depois de "atendimento(s)", "número", "nº" ou "OS" ("15", "15 e 16", "15, 16 e 17"). */
function numerosDoAtendimento(n: string): number[] {
  const lista = n.match(/\b(?:atendimentos?|numeros?|n|os)\s+(\d+(?:\s+(?:e\s+)?\d+)*)/);
  if (!lista) return [];
  return [...new Set((lista[1].match(/\d+/g) ?? []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, 20);
}

export type ComandoPagamento =
  | { tipo: "pago"; numeros: number[]; forma: string | null; data: string | null; conta: string | null }
  | { tipo: "aberto"; numeros: number[] };

/**
 * "Atendimento 15 pago em Pix na conta Nubank dia 10/12" (pago) ou "atendimento 15 em aberto" (volta a pendente).
 * Para marcar como pago a forma de pagamento e a data são obrigatórias (quem chama pergunta o que faltar); a conta é opcional.
 * `contas` são as contas já usadas, para reconhecer o nome certo. Devolve null quando não é esse comando.
 */
export function comandoPagamento(texto: string, hoje: string, contas: string[] = []): ComandoPagamento | null {
  const n = normalizar(texto);
  if (/\blaudos?\b/.test(n)) return null;
  if (/\b(projecao|projecoes|chapa|chapas|tutor|ecg|raio|plantao|kg|anos|meses)\b/.test(n)) return null;
  const numeros = numerosDoAtendimento(n);
  if (numeros.length === 0) return null;

  const aberto = /\b(em aberto|aberto|aberta|pendente|pendentes|nao pago|nao pagos|nao pagou|nao foi pago|desfazer pagamento|estornar|estorno)\b/.test(n);
  const pago = /\b(pago|pagos|paga|pagas|pagou|paguei|pagaram|recebi|recebido|recebidos|quitado|quitados|quitei)\b/.test(n);
  if (aberto && !/\b(pago|paga|pagou)\b.*\b(aberto|pendente)\b/.test(n)) return { tipo: "aberto", numeros };
  if (!pago) return null;

  return { tipo: "pago", numeros, ...detalhesPagamento(texto, hoje, contas) };
}

/** Forma, data e conta que aparecem numa fala (cada um null se não foi dito). Serve também para completar um pagamento pendente. */
export function detalhesPagamento(texto: string, hoje: string, contas: string[] = []): { forma: string | null; data: string | null; conta: string | null } {
  const n = normalizar(texto);
  // conta: uma já conhecida citada na fala, ou o que vem depois de "conta"
  let conta: string | null = null;
  for (const c of contas) {
    if (normalizar(c) && n.includes(normalizar(c))) { conta = c; break; }
  }
  if (!conta) {
    const m = n.match(/\bconta (?:do |da |de |no |na )?([a-z][a-z0-9]*(?: (?!dia\b|data\b|hoje\b|ontem\b|em\b|pix\b|boleto\b|no\b|na\b|e\b)[a-z][a-z0-9]*)?)/);
    if (m) conta = m[1].split(" ").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
  }
  return { forma: formaFalada(n), data: dataFalada(texto, hoje), conta };
}

export type ComandoResumoClinica = { achado: Achado; mes: string };

/**
 * "Resumo da clínica AmiPets", "fechamento da Vetcenter", "cobrança da clínica Petlar mês passado": pede o relatório
 * (com PDF) de uma clínica no mês. Sem mês falado, vale o mês atual (até hoje). Devolve null se não for esse pedido.
 */
export function comandoResumoClinica(texto: string, clinicas: Opcao[], hoje: string): ComandoResumoClinica | null {
  const n = normalizar(texto);
  if (!/\b(resumo|fechamento|fechar|cobranca|relatorio|extrato|pdf|pendencias|pendente|pendentes)\b/.test(n)) return null;
  if (/\b(projecao|projecoes|chapa|chapas|tutor|ecg|raio|plantao|kg|anos|laudo|laudos)\b/.test(n)) return null;

  // mês pedido
  let mes = hoje.slice(0, 7);
  const [a, m] = hoje.split("-").map(Number);
  if (/\bmes passado\b|\bultimo mes\b|\bmes anterior\b/.test(n)) mes = m === 1 ? `${a - 1}-12` : `${a}-${dois(m - 1)}`;
  else {
    const nomeMesFalado = MESES_FALADOS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(n));
    if (nomeMesFalado >= 0) mes = `${nomeMesFalado + 1 > m ? a - 1 : a}-${dois(nomeMesFalado + 1)}`;
  }

  // clínica: um nome cadastrado dentro da frase (o maior) ou o que vem depois de "clínica"
  const dentro = clinicas
    .filter((c) => normalizar(c.nome) && ` ${n} `.includes(` ${normalizar(c.nome)} `))
    .sort((x, y) => normalizar(y.nome).length - normalizar(x.nome).length)[0];
  if (dentro) return { achado: { tipo: "ok", id: dentro.id, nome: dentro.nome }, mes };

  const depois = n.match(/\bclinica (?:da |do |de |a |o )?(.+)$/);
  if (!depois) return null;
  const fala = depois[1].replace(/\b(ate|do mes|no mes|mes|de janeiro|atual|hoje|agora|por favor|em pdf|pdf)\b.*$/, "").trim();
  return { achado: acharPorNome(clinicas, fala || null), mes };
}

export type Opcao = { id: string; nome: string };
export type Achado = { tipo: "ok"; id: string; nome: string } | { tipo: "nenhum" } | { tipo: "ambiguo"; nomes: string[] };

/**
 * Procura um nome (como a pessoa falou) numa lista de cadastros.
 * 1) igual (sem acento/maiúscula); 2) um contém o outro (ex.: "Vetcenter" ~ "Vet Center Centro").
 * Se mais de um serve, devolve "ambíguo" para perguntar.
 */
export function acharPorNome(lista: Opcao[], dito: string | null | undefined): Achado {
  const alvo = normalizar(dito ?? "");
  if (!alvo) return { tipo: "nenhum" };
  const exato = lista.filter((o) => normalizar(o.nome) === alvo);
  if (exato.length === 1) return { tipo: "ok", id: exato[0].id, nome: exato[0].nome };
  const semEspaco = alvo.replace(/ /g, "");
  const parecidos = lista.filter((o) => {
    const n = normalizar(o.nome);
    const nSem = n.replace(/ /g, "");
    return n.includes(alvo) || alvo.includes(n) || nSem.includes(semEspaco) || semEspaco.includes(nSem);
  });
  if (parecidos.length === 1) return { tipo: "ok", id: parecidos[0].id, nome: parecidos[0].nome };
  if (parecidos.length > 1) return { tipo: "ambiguo", nomes: parecidos.map((o) => o.nome) };
  return { tipo: "nenhum" };
}
