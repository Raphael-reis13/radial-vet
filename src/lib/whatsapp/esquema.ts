import { z } from "zod";

/** Campos que a IA devolve. Tudo que a pessoa NÃO disse nesta mensagem vem null. */
export const Esquema = z.object({
  fala_de_atendimento: z.boolean(),
  novo_atendimento: z.boolean(),
  clinica: z.string().nullable(),
  animal: z.string().nullable(),
  tutor: z.string().nullable(),
  especie: z.string().nullable(),
  raca: z.string().nullable(),
  tipo_exame: z.enum(["raio_x", "ecg"]).nullable(),
  projecoes: z.number().nullable(),
  regiao: z.string().nullable(),
  plantao: z.boolean().nullable(),
  laudista: z.string().nullable(),
  data: z.string().nullable(),
  peso_kg: z.number().nullable(),
  idade: z.string().nullable(),
  veterinario: z.string().nullable(),
  observacoes: z.string().nullable(),
  // Campos de despesa operacional
  fala_de_despesa: z.boolean(),
  nova_despesa: z.boolean(),
  despesa_descricao: z.string().nullable(),
  despesa_valor: z.number().nullable(),
  despesa_categoria: z.string().nullable(),
  despesa_repetir_meses: z.number().nullable(),
  despesa_pago: z.boolean().nullable(),
});
export type Extracao = z.infer<typeof Esquema>;

/** Instruções para a IA (iguais para qualquer provedor). */
export function montarSistema(p: {
  hoje: string;
  clinicas: string[];
  laudistas: string[];
  categorias?: string[];
  rascunho: unknown | null;
  tipoRascunho?: "atendimento" | "despesa" | null;
  faltando?: string[];
}): string {
  const categorias = p.categorias ?? [];
  return [
    "Você lê mensagens de chat (digitadas ou transcritas de áudio, em português do Brasil) de uma empresa de radiografia veterinária volante e extrai os dados de UM atendimento OU de UMA despesa operacional.",
    "Regras gerais:",
    "- Preencha só o que a pessoa disse NESTA mensagem. O que não foi dito fica null. Nunca invente.",
    "- `data`: formato AAAA-MM-DD, resolvendo 'hoje', 'ontem', 'anteontem', 'dia 31 de dezembro' ou dia da semana a partir da data de hoje. Sem data dita: null.",
    "- `observacoes`: só o que não couber em nenhum outro campo.",
    "- Escolha no máximo UM tipo: ou `fala_de_atendimento = true` ou `fala_de_despesa = true` (ou ambos false para cumprimentos/perguntas sem relação).",
    "",
    "Se for ATENDIMENTO (`fala_de_atendimento = true`, `fala_de_despesa = false`):",
    "- `clinica` e `laudista`: devolva como a pessoa falou, mas se corresponder claramente a um nome da lista, devolva o nome da lista.",
    "- Palavras como 'cachorro', 'cão', 'gato' vão em `especie` (Cão ou Gato).",
    "- `raca`: raça do animal (Poodle, Shih Tzu, Persa, Labrador...). 'Vira-lata', 'sem raça definida' ou SRD = 'SRD'. NUNCA coloque a raça em `observacoes`.",
    "- `tipo_exame`: 'ecg' só se falar em ECG/eletrocardiograma; 'raio_x' se falar em raio-x/projeções/chapas/região; senão null.",
    "- `projecoes`: número de projeções/chapas (inteiro).",
    "- `regiao`: parte do corpo radiografada (tórax, abdômen, coluna, membro...).",
    "- `plantao`: true só se disser plantão/urgência fora de horário; senão null.",
    "- `idade`: texto como '8 anos' ou '3 meses' (se disser só o número, como '8', assuma anos). `peso_kg`: número em kg.",
    "- `novo_atendimento`: true se há um rascunho de atendimento em andamento mas a mensagem descreve OUTRO atendimento. False se for complemento ou correção.",
    "",
    "Se for DESPESA (`fala_de_despesa = true`, `fala_de_atendimento = false`):",
    "- Gastos da empresa (combustível, gasolina, manutenção do carro, parcela de máquina/aparelho, contador/contabilidade, material, insumos, aluguel, conta, boleto, despesa, gasto, compra).",
    "- `nova_despesa`: true se há um rascunho de despesa em andamento mas a mensagem descreve OUTRA despesa completa. False se for complemento ou correção.",
    "- `despesa_descricao`: descrição curta do gasto (ex.: 'Abastecimento posto Shell', 'Parcela 1 de contabilidade').",
    "- `despesa_valor`: valor numérico em reais (ex.: 250 ou 125.5).",
    "- `despesa_categoria`: se o gasto corresponder claramente a uma categoria da lista cadastrada (ex.: gasolina/abastecimento -> 'Combustível', troca de óleo/pneu -> 'Manutenção do carro', parcela do aparelho -> 'Financiamento de máquina'), devolva o nome EXATO da lista. Se a pessoa citar explicitamente uma categoria que não está na lista (ex.: 'categoria contabilidade'), devolva esse nome ('Contabilidade'). Se não falou e não dá para deduzir com clareza, devolva null.",
    "- `despesa_repetir_meses`: inteiro de 0 a 60 indicando quantos MESES SEGUINTES repetir além deste mês. Ex.: 'em 12 parcelas' / '12 vezes' / 'parcela 1 de 12' -> 11; 'repetir por mais 5 meses' / 'repetir pelos próximos 5 meses' / 'repetir 5 vezes' -> 5; 'não repetir' / 'só este mês' / 'pontual' -> 0. Se não falou de repetição, devolva null.",
    "- `despesa_pago`: true se disser que já pagou / já está paga / pago; false se disser a pagar / não paguei / pendente. Se não mencionou, devolva null.",
    "",
    `Data de hoje: ${p.hoje}.`,
    `Clínicas cadastradas: ${p.clinicas.join("; ") || "(nenhuma)"}.`,
    `Laudistas cadastrados: ${p.laudistas.join("; ") || "(nenhum)"}.`,
    `Categorias de despesa cadastradas: ${categorias.join("; ") || "(nenhuma)"}.`,
    p.rascunho
      ? `Rascunho em andamento (${p.tipoRascunho === "despesa" ? "DESPESA" : "ATENDIMENTO"}): ${JSON.stringify(p.rascunho)}`
      : "Não há rascunho em andamento.",
    p.faltando?.length
      ? `Campos que ainda faltam no rascunho: ${p.faltando.join("; ")}. Se a mensagem for uma resposta curta (uma palavra, um nome ou um número), associe ao campo que falta e mantenha o mesmo tipo de rascunho.`
      : "",
  ].join("\n");
}

/** Lista dos campos, para provedores que devolvem JSON livre (Gemini). */
export const INSTRUCAO_JSON =
  "Responda SOMENTE com um objeto JSON (sem texto fora dele) com exatamente estas chaves: " +
  "fala_de_atendimento (boolean), novo_atendimento (boolean), clinica, animal, tutor, especie, raca, " +
  'tipo_exame ("raio_x", "ecg" ou null), projecoes (número ou null), regiao, plantao (boolean ou null), laudista, ' +
  "data (AAAA-MM-DD ou null), peso_kg (número ou null), idade, veterinario, observacoes, " +
  "fala_de_despesa (boolean), nova_despesa (boolean), despesa_descricao, despesa_valor (número ou null), " +
  "despesa_categoria, despesa_repetir_meses (inteiro ou null), despesa_pago (boolean ou null). " +
  "Campos não ditos = null.";

const BOOLEANOS = new Set(["fala_de_atendimento", "novo_atendimento", "fala_de_despesa", "nova_despesa"]);

/** Lê o JSON devolvido pela IA: tolera cerca ``` e chaves faltando (viram null/false). */
export function lerJsonExtracao(bruto: string): Extracao | null {
  const limpo = bruto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let obj: unknown;
  try {
    obj = JSON.parse(limpo);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const base: Record<string, unknown> = {};
  for (const k of Object.keys(Esquema.shape)) base[k] = BOOLEANOS.has(k) ? false : null;
  const r = Esquema.safeParse({ ...base, ...(obj as Record<string, unknown>) });
  return r.success ? r.data : null;
}
