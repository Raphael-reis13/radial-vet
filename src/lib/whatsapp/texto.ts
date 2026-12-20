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

export type Comando = "sim" | "nao" | "editar" | "resumo_dia" | "resumo_mes" | "ajuda" | "desfazer" | null;

/** Comandos curtos que não precisam de IA. */
export function comandoSimples(texto: string): Comando {
  const n = normalizar(texto);
  if (["sim", "s", "ok", "confirmo", "confirmar", "confirma", "isso", "pode lancar", "lancar", "certo", "correto"].includes(n)) return "sim";
  if (["nao", "n", "cancelar", "cancela", "cancelado", "descartar", "esquece"].includes(n)) return "nao";
  if (["editar", "edita", "corrigir", "alterar", "mudar", "acrescentar", "adicionar"].includes(n)) return "editar";
  if (["resumo", "resumo hoje", "resumo dia", "resumo do dia", "hoje"].includes(n)) return "resumo_dia";
  if (["resumo mes", "resumo do mes", "resumo mensal", "mes"].includes(n)) return "resumo_mes";
  if (["ajuda", "help", "menu", "oi", "ola", "start", "comecar"].includes(n)) return "ajuda";
  if (["desfazer", "desfaz", "desfazer ultimo", "apagar ultimo", "cancelar ultimo"].includes(n)) return "desfazer";
  return null;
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
