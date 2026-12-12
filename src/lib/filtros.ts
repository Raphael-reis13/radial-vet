/** Transforma um parâmetro da URL (um valor, vários ou nenhum) em lista de textos. */
export function listaParam(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).map((x) => x.trim()).filter(Boolean);
}

/** Só aceita ids no formato uuid (evita texto estranho dentro de filtros .or()). */
export const soUuids = (l: string[]) => l.filter((x) => /^[0-9a-f-]{36}$/i.test(x));
