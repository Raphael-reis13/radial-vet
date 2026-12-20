/** Formas de pagamento que o PDF de cobrança pode oferecer à clínica ("Como pagar"). */
export const FORMAS_COBRANCA = [
  { id: "pix", rotulo: "Pix" },
  { id: "transferencia", rotulo: "Transferência bancária" },
  { id: "boleto", rotulo: "Boleto" },
] as const;

export type FormaCobranca = (typeof FORMAS_COBRANCA)[number]["id"];

type DadosEmpresa = { chave_pix?: string | null; dados_bancarios?: string | null; empresa_nome?: string | null; empresa_cnpj?: string | null };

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

/** `linhas` são os dados em si (chave, conta...); `instrucoes` são as orientações curtas de como pagar. */
export type BlocoForma = { forma: FormaCobranca; titulo: string; linhas: string[]; instrucoes: string[] };

/**
 * O que mostrar para cada forma escolhida. Forma sem dados (Pix sem chave, transferência sem dados bancários)
 * fica de fora para não sair um campo vazio no PDF.
 */
export function blocosDeForma(formas: FormaCobranca[], empresa: DadosEmpresa, referencia?: string): BlocoForma[] {
  const blocos: BlocoForma[] = [];
  const favorecido = [empresa.empresa_nome?.trim(), empresa.empresa_cnpj?.trim() && `CNPJ ${empresa.empresa_cnpj.trim()}`].filter(Boolean).join(" · ");
  const ref = referencia ? `Identifique o pagamento como: ${referencia}.` : null;
  for (const forma of formas) {
    if (forma === "pix" && empresa.chave_pix?.trim()) {
      blocos.push({
        forma, titulo: "Pix", linhas: [empresa.chave_pix.trim()],
        instrucoes: [favorecido ? `Antes de confirmar, confira se o recebedor é ${favorecido}.` : "Antes de confirmar, confira o nome do recebedor.", ...(ref ? [ref] : [])],
      });
    } else if (forma === "transferencia" && empresa.dados_bancarios?.trim()) {
      const linhas = empresa.dados_bancarios.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6);
      blocos.push({
        forma, titulo: "Transferência bancária", linhas,
        instrucoes: [favorecido ? `Confira o favorecido (${favorecido}) antes de confirmar.` : "Confira o favorecido antes de confirmar.", ...(ref ? [ref] : [])],
      });
    } else if (forma === "boleto") {
      blocos.push({
        forma, titulo: "Boleto bancário", linhas: ["Enviado somente pelos canais oficiais da empresa (e-mail ou WhatsApp cadastrado)."],
        instrucoes: [
          favorecido ? `Antes de pagar, confira o beneficiário: ${favorecido}.` : "Antes de pagar, confira o beneficiário.",
          "Pague até o vencimento; depois dele, solicite a segunda via.",
          "A compensação pode levar até 3 dias úteis.",
        ],
      });
    }
  }
  return blocos;
}

/** Texto curto para a mensagem de WhatsApp/e-mail e para o Excel. */
export function textoFormas(formas: FormaCobranca[], empresa: DadosEmpresa): string[] {
  return blocosDeForma(formas, empresa).map((b) => `${b.titulo}: ${b.linhas.join(" · ")}`);
}
