import { z } from "zod";

/** Campos que a IA devolve. Tudo que a pessoa NÃO disse nesta mensagem vem null. */
export const Esquema = z.object({
  fala_de_atendimento: z.boolean(),
  novo_atendimento: z.boolean(),
  clinica: z.string().nullable(),
  animal: z.string().nullable(),
  tutor: z.string().nullable(),
  especie: z.string().nullable(),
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
});
export type Extracao = z.infer<typeof Esquema>;

/** Instruções para a IA (iguais para qualquer provedor). */
export function montarSistema(p: { hoje: string; clinicas: string[]; laudistas: string[]; rascunho: unknown | null }): string {
  return [
    "Você lê mensagens de chat (digitadas ou transcritas de áudio, em português do Brasil) de uma empresa de radiografia veterinária volante e extrai os dados de UM atendimento.",
    "Regras:",
    "- Preencha só o que a pessoa disse NESTA mensagem. O que não foi dito fica null. Nunca invente.",
    "- `clinica` e `laudista`: devolva como a pessoa falou, mas se corresponder claramente a um nome da lista, devolva o nome da lista.",
    "- Palavras como 'cachorro', 'cão', 'gato' vão em `especie` (Cão ou Gato).",
    "- `tipo_exame`: 'ecg' só se falar em ECG/eletrocardiograma; 'raio_x' se falar em raio-x/projeções/chapas/região; senão null.",
    "- `projecoes`: número de projeções/chapas (inteiro).",
    "- `regiao`: parte do corpo radiografada (tórax, abdômen, coluna, membro...).",
    "- `plantao`: true só se disser plantão/urgência fora de horário; senão null.",
    "- `data`: formato AAAA-MM-DD, resolvendo 'hoje', 'ontem', 'anteontem' ou dia da semana a partir da data de hoje. Sem data dita: null.",
    "- `idade`: texto como '8 anos' ou '3 meses'. `peso_kg`: número em kg.",
    "- `fala_de_atendimento`: true se a mensagem traz dados de um atendimento (novo ou correção). False para cumprimentos, perguntas ou assuntos sem relação.",
    "- `novo_atendimento`: true se há um rascunho em andamento mas a mensagem descreve OUTRO atendimento (outro animal/clínica completos). False se for complemento ou correção do rascunho, ou se não há rascunho.",
    `Data de hoje: ${p.hoje}.`,
    `Clínicas cadastradas: ${p.clinicas.join("; ") || "(nenhuma)"}.`,
    `Laudistas cadastrados: ${p.laudistas.join("; ") || "(nenhum)"}.`,
    p.rascunho ? `Rascunho em andamento: ${JSON.stringify(p.rascunho)}` : "Não há rascunho em andamento.",
  ].join("\n");
}

/** Lista dos campos, para provedores que devolvem JSON livre (Gemini). */
export const INSTRUCAO_JSON =
  "Responda SOMENTE com um objeto JSON (sem texto fora dele) com exatamente estas chaves: " +
  "fala_de_atendimento (boolean), novo_atendimento (boolean), clinica, animal, tutor, especie, " +
  'tipo_exame ("raio_x", "ecg" ou null), projecoes (número ou null), regiao, plantao (boolean ou null), laudista, ' +
  "data (AAAA-MM-DD ou null), peso_kg (número ou null), idade, veterinario, observacoes. " +
  "Campos de texto não ditos = null.";

/** Lê o JSON devolvido pela IA: tolera cerca ``` e chaves faltando (viram null). */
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
  for (const k of Object.keys(Esquema.shape)) base[k] = k === "fala_de_atendimento" || k === "novo_atendimento" ? false : null;
  const r = Esquema.safeParse({ ...base, ...(obj as Record<string, unknown>) });
  return r.success ? r.data : null;
}
