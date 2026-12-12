/**
 * Chave para comparar números de WhatsApp do Brasil.
 * A Meta às vezes entrega o número SEM o nono dígito (5531 8915-5575) mesmo quando o cadastro tem
 * (5531 98915-5575). Comparamos por DDI + DDD + últimos 8 dígitos.
 */
export function chaveNumero(bruto: string): string {
  const d = String(bruto ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return "55" + d.slice(2, 4) + d.slice(-8);
  return d;
}

export const mesmoNumero = (a: string, b: string) => chaveNumero(a) !== "" && chaveNumero(a) === chaveNumero(b);
