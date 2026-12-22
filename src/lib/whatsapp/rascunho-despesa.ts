import { somarMeses } from "../datas.ts";
import { moeda } from "./rascunho.ts";
import { acharPorNome } from "./texto.ts";
import type { Extracao } from "./esquema.ts";

/** Despesa em construção no bot (WhatsApp/Telegram), guardada até o usuário confirmar com "sim". */
export type RascunhoDespesa = {
  tipo: "despesa";
  data: string | null; // AAAA-MM-DD (null => hoje)
  descricao: string | null;
  valor: number | null;
  categoria: string | null;
  categoria_sugerida: string | null; // categoria falada que ainda não existe no cadastro
  categoria_nova: boolean; // true quando o usuário confirmou criar a nova categoria
  repetir_meses: number; // 0 = só este mês; N = mais N meses seguintes (total N + 1)
  pago: boolean;
  observacoes: string | null;
  veio_de_audio: boolean;
};

export const rascunhoDespesaVazio = (): RascunhoDespesa => ({
  tipo: "despesa",
  data: null,
  descricao: null,
  valor: null,
  categoria: null,
  categoria_sugerida: null,
  categoria_nova: false,
  repetir_meses: 0,
  pago: false,
  observacoes: null,
  veio_de_audio: false,
});

export function ehRascunhoDespesa(v: unknown): v is RascunhoDespesa {
  return Boolean(v && typeof v === "object" && (v as { tipo?: unknown }).tipo === "despesa");
}

type Falta = { rotulo: string; exemplo: string };

function faltasDespesa(r: RascunhoDespesa): Falta[] {
  const f: Falta[] = [];
  if (!r.descricao) f.push({ rotulo: "descrição", exemplo: "descrição abastecimento posto Shell" });
  if (r.valor === null || !Number.isFinite(r.valor) || r.valor < 0) f.push({ rotulo: "valor", exemplo: "valor 250" });
  if (!r.categoria) {
    f.push({
      rotulo: r.categoria_sugerida
        ? `categoria ("${r.categoria_sugerida}" ainda não está cadastrada)`
        : "categoria",
      exemplo: "categoria Combustível",
    });
  }
  return f;
}

/** Campos que ainda precisam ser informados ou confirmados antes de lançar a despesa. */
export const camposFaltandoDespesa = (r: RascunhoDespesa): string[] => faltasDespesa(r).map((x) => x.rotulo);

const primeiraMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const mesBR = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Junta os campos de despesa extraídos pela IA ao rascunho (só sobrescreve o que veio preenchido). */
export function mesclarDespesa(base: RascunhoDespesa, e: Extracao, categorias: string[]): RascunhoDespesa {
  const r: RascunhoDespesa = { ...base };
  const txt = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

  if (txt(e.data) && /^\d{4}-\d{2}-\d{2}$/.test(e.data!)) r.data = e.data;
  if (txt(e.despesa_descricao)) r.descricao = primeiraMaiuscula(txt(e.despesa_descricao)!);
  if (e.despesa_valor !== null && e.despesa_valor !== undefined && Number.isFinite(e.despesa_valor) && e.despesa_valor >= 0) {
    r.valor = Math.round(e.despesa_valor * 100) / 100;
  }
  if (txt(e.despesa_categoria)) {
    const dita = txt(e.despesa_categoria)!;
    const opcoes = categorias.map((c) => ({ id: c, nome: c }));
    const a = acharPorNome(opcoes, dita);
    if (a.tipo === "ok") {
      r.categoria = a.nome;
      r.categoria_sugerida = null;
      r.categoria_nova = false;
    } else {
      r.categoria = null;
      r.categoria_sugerida = primeiraMaiuscula(dita);
      r.categoria_nova = false;
    }
  }
  if (e.despesa_repetir_meses !== null && e.despesa_repetir_meses !== undefined && Number.isFinite(e.despesa_repetir_meses)) {
    r.repetir_meses = Math.min(60, Math.max(0, Math.floor(e.despesa_repetir_meses)));
  }
  if (e.despesa_pago !== null && e.despesa_pago !== undefined) {
    r.pago = e.despesa_pago;
  }
  if (txt(e.observacoes)) r.observacoes = txt(e.observacoes);
  return r;
}

/** Resumo da despesa em andamento (sempre mostra todos os campos, inclusive repetição e situação). */
export function linhasResumoDespesa(r: RascunhoDespesa, hoje: string): string[] {
  const dataEfetiva = r.data ?? hoje;
  const catTexto = r.categoria
    ? r.categoria_nova
      ? `${r.categoria} _(nova — será criada ao lançar)_`
      : r.categoria
    : r.categoria_sugerida
      ? `— ("${r.categoria_sugerida}" não está cadastrada)`
      : "—";
  const repTexto =
    r.repetir_meses > 0
      ? `${r.repetir_meses + 1}x no total (este mês + ${r.repetir_meses} seguinte${r.repetir_meses === 1 ? "" : "s"}, até ${mesBR(somarMeses(dataEfetiva, r.repetir_meses))})`
      : "não (só este mês)";
  const sitTexto = r.pago
    ? r.repetir_meses > 0
      ? "1ª parcela paga · demais a pagar"
      : "Paga"
    : "A pagar";

  const linhas = [
    `💸 *Despesa* (${dataBR(dataEfetiva)}${r.data === null ? ", hoje" : ""})`,
    `Descrição: ${r.descricao ?? "—"}`,
    `Valor: ${r.valor !== null ? moeda(r.valor) : "—"}`,
    `Categoria: ${catTexto}`,
    `Repetir: ${repTexto}`,
    `Situação: ${sitTexto}`,
  ];
  if (r.observacoes) linhas.push(`Obs.: ${r.observacoes}`);
  return linhas;
}

/** Texto de confirmação da despesa enviado no WhatsApp/Telegram. */
export function textoConfirmacaoDespesa(r: RascunhoDespesa, hoje: string, categorias: string[]): string {
  const falta = faltasDespesa(r);
  const linhas = linhasResumoDespesa(r, hoje);

  if (falta.length) {
    linhas.push("", "⚠️ *Ainda falta informar* (obrigatório):", ...falta.map((x) => `• ${x.rotulo}`));
    if (!r.categoria) {
      linhas.push("", `Categorias disponíveis: ${categorias.join(", ")}.`);
      if (r.categoria_sugerida) {
        linhas.push(
          `Escolha uma das categorias acima (nos botões ou respondendo o nome) ou toque em *Criar e usar "${r.categoria_sugerida}"* para criar essa categoria nova.`,
        );
      } else {
        linhas.push(
          `Escolha uma das categorias acima (nos botões ou respondendo o nome), ou mande o nome de uma nova (ex.: _categoria Contabilidade_).`,
        );
      }
    }
    const outros = falta.filter((x) => !x.rotulo.startsWith("categoria"));
    if (outros.length) {
      linhas.push("", `Mande o que falta por texto ou áudio. Ex.: _${outros.map((x) => x.exemplo).join(", ")}_`);
    }
    linhas.push("Para trocar algo já informado, é só falar de novo. Toque em *Editar* se precisar de ajuda ou em *Cancelar* para descartar.");
  } else {
    linhas.push(
      "",
      'Responda *SIM* para lançar, ou mande o que quer corrigir/acrescentar (ex.: "repetir 5 meses", "já paga", "categoria Combustível"). Toque em *Editar* para ver as opções.',
    );
  }
  return linhas.join("\n");
}

/** Explica como corrigir ou acrescentar algo na despesa em andamento (botão "Editar"). */
export function textoEditarDespesa(r: RascunhoDespesa, hoje: string, categorias: string[]): string {
  return [
    ...linhasResumoDespesa(r, hoje),
    "",
    "✏️ *O que quer mudar ou acrescentar?* Mande só isso, por texto ou áudio. Exemplos:",
    "• _valor 320_ · _data ontem_ · _data 31/12_ · _descrição troca de óleo_",
    `• _categoria ${categorias[0] ?? "Combustível"}_ (ou crie uma nova: _categoria Contabilidade_)`,
    "• _repetir por 5 meses_ · _em 12 parcelas_ · _não repetir_",
    "• _já paga_ ou _a pagar_",
    "• _observação: nota no e-mail_",
    "",
    `Categorias cadastradas: ${categorias.join(", ")}.`,
  ].join("\n");
}
