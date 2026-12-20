/** Formas de pagamento que o PDF de cobrança pode oferecer à clínica ("Como pagar"). */
export const FORMAS_COBRANCA = [
  { id: "pix", rotulo: "Pix" },
  { id: "transferencia", rotulo: "Transferência bancária" },
  { id: "boleto", rotulo: "Boleto" },
] as const;

export type FormaCobranca = (typeof FORMAS_COBRANCA)[number]["id"];

type DadosEmpresa = { chave_pix?: string | null; dados_bancarios?: string | null };

const ids = FORMAS_COBRANCA.map((f) => f.id) as string[];

/**
 * Lê as formas escolhidas na tela (parâmetro `pg`, ex.: "pix,boleto"; "nenhuma" = nenhuma).
 * Sem parâmetro, oferece as que já têm dados cadastrados (Pix com chave, transferência com dados bancários).
 */
export function lerFormas(param: string | null | undefined, empresa: DadosEmpresa): FormaCobranca[] {
  if (param === null || param === undefined || param === "") {
    const padrao: FormaCobranca[] = [];
    if (empresa.chave_pix?.trim()) padrao.push("pix");
    if (empresa.dados_bancarios?.trim()) padrao.push("transferencia");
    return padrao;
  }
  if (param === "nenhuma") return [];
  const pedidas = param.split(",").map((x) => x.trim()).filter((x) => ids.includes(x));
  return FORMAS_COBRANCA.map((f) => f.id).filter((id) => pedidas.includes(id));
}

/** Valor do parâmetro `pg` para uma lista de formas. */
export const paramFormas = (formas: FormaCobranca[]) => (formas.length ? formas.join(",") : "nenhuma");

export type BlocoForma = { forma: FormaCobranca; titulo: string; linhas: string[] };

/**
 * O que mostrar para cada forma escolhida. Forma sem dados (Pix sem chave, transferência sem dados bancários)
 * fica de fora para não sair um campo vazio no PDF.
 */
export function blocosDeForma(formas: FormaCobranca[], empresa: DadosEmpresa): BlocoForma[] {
  const blocos: BlocoForma[] = [];
  for (const forma of formas) {
    if (forma === "pix" && empresa.chave_pix?.trim()) {
      blocos.push({ forma, titulo: "Pix", linhas: [empresa.chave_pix.trim()] });
    } else if (forma === "transferencia" && empresa.dados_bancarios?.trim()) {
      const linhas = empresa.dados_bancarios.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6);
      blocos.push({ forma, titulo: "Transferência bancária", linhas });
    } else if (forma === "boleto") {
      blocos.push({ forma, titulo: "Boleto", linhas: ["Será enviado ao e-mail ou WhatsApp cadastrado."] });
    }
  }
  return blocos;
}

/** Texto curto para a mensagem de WhatsApp/e-mail e para o Excel. */
export function textoFormas(formas: FormaCobranca[], empresa: DadosEmpresa): string[] {
  return blocosDeForma(formas, empresa).map((b) => `${b.titulo}: ${b.linhas.join(" · ")}`);
}
