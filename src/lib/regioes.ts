import type { SupabaseClient } from "@supabase/supabase-js";

// Regiões mais comuns em radiografia veterinária, agrupadas.
export const GRUPOS_REGIAO: { grupo: string; itens: string[] }[] = [
  { grupo: "Tronco", itens: ["Tórax", "Abdômen", "Tórax e abdômen", "Pelve"] },
  { grupo: "Cabeça e pescoço", itens: ["Crânio", "Pescoço / cervical", "Dentário / boca", "Seios da face"] },
  { grupo: "Coluna", itens: ["Coluna cervical", "Coluna toracolombar", "Coluna lombossacra", "Coluna completa", "Cauda"] },
  { grupo: "Membro torácico", itens: ["Ombro", "Úmero", "Cotovelo", "Rádio / ulna", "Carpo", "Pata torácica", "Membro torácico"] },
  { grupo: "Membro pélvico", itens: ["Quadril (coxofemoral)", "Fêmur", "Joelho", "Tíbia / fíbula", "Tarso", "Pata pélvica", "Membro pélvico"] },
  { grupo: "Geral", itens: ["Corpo inteiro"] },
];
export const REGIOES_PADRAO = GRUPOS_REGIAO.flatMap((g) => g.itens);

/** Regiões criadas pela equipe. Se a tabela ainda não existe (migração 004), devolve lista vazia. */
export async function carregarRegioesExtras(supabase: SupabaseClient): Promise<string[]> {
  try {
    const { data, error } = await supabase.from("regioes").select("nome").order("nome");
    if (error || !data) return [];
    return data.map((r) => r.nome as string);
  } catch {
    return [];
  }
}
