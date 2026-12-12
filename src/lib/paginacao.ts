// O Supabase devolve no máximo 1000 linhas por consulta (padrão da API).
// Passando disso, o resto simplesmente some, sem erro. Esta função busca em blocos
// de 1000 até acabar, então totais e listas ficam completos.

const TAMANHO_BLOCO = 1000;

type Resposta<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Busca TODAS as linhas de uma consulta, 1000 por vez.
 * `bloco` recebe o intervalo (de, ate) e deve devolver a consulta com `.range(de, ate)`.
 * A consulta precisa ter ordenação estável (termine com `.order("id")`), senão linhas
 * podem repetir ou faltar entre um bloco e outro.
 */
export async function buscarTudo<T>(bloco: (de: number, ate: number) => Resposta<T>): Promise<T[]> {
  const tudo: T[] = [];
  for (let de = 0; ; de += TAMANHO_BLOCO) {
    const { data, error } = await bloco(de, de + TAMANHO_BLOCO - 1);
    if (error) throw new Error(`Erro ao buscar dados: ${error.message}`);
    if (!data || data.length === 0) break;
    tudo.push(...data);
    if (data.length < TAMANHO_BLOCO) break;
  }
  return tudo;
}
