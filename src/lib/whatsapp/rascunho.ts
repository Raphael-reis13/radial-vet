/** Atendimento em construção, guardado até a pessoa responder "sim". */
export type Rascunho = {
  clinica_id: string | null;
  clinica_nome: string | null; // nome cadastrado (quando reconhecido)
  clinica_dito: string | null; // como a pessoa falou (quando não reconhecido)
  animal: string | null;
  tutor: string | null;
  especie: string | null;
  tipo_exame: "raio_x" | "ecg";
  projecoes: number | null;
  regiao: string | null;
  plantao: boolean;
  laudista_id: string | null;
  laudista_nome: string | null;
  laudista_dito: string | null;
  data: string | null; // AAAA-MM-DD
  peso_kg: number | null;
  idade: string | null;
  veterinario: string | null;
  observacoes: string | null;
  veio_de_audio: boolean;
};

export const rascunhoVazio = (): Rascunho => ({
  clinica_id: null, clinica_nome: null, clinica_dito: null, animal: null, tutor: null, especie: null,
  tipo_exame: "raio_x", projecoes: null, regiao: null, plantao: false,
  laudista_id: null, laudista_nome: null, laudista_dito: null, data: null, peso_kg: null, idade: null,
  veterinario: null, observacoes: null, veio_de_audio: false,
});

/** O que ainda precisa ser informado antes de lançar. */
export function camposFaltando(r: Rascunho): string[] {
  const falta: string[] = [];
  if (!r.clinica_id) falta.push(r.clinica_dito ? `clínica (não encontrei "${r.clinica_dito}" no cadastro)` : "clínica");
  if (!r.animal) falta.push("nome do animal");
  if (r.tipo_exame === "raio_x" && !r.projecoes) falta.push("número de projeções");
  return falta;
}

export const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (iso: string) => iso.split("-").reverse().join("/");

/** Texto de confirmação enviado pelo WhatsApp. */
export function textoConfirmacao(r: Rascunho, valor: number | null, hoje: string): string {
  const falta = camposFaltando(r);
  const linhas = [
    `*Atendimento* (${dataBR(r.data ?? hoje)}${r.data === null ? ", hoje" : ""})`,
    `Clínica: ${r.clinica_nome ?? "—"}`,
    `Animal: ${r.animal ?? "—"}${r.especie ? ` (${r.especie})` : ""}`,
    `Tutor: ${r.tutor ?? "não informado"}`,
    r.tipo_exame === "ecg" ? "Exame: ECG" : `Exame: Raio-X · ${r.projecoes ?? "—"} projeç${r.projecoes === 1 ? "ão" : "ões"}${r.regiao ? ` · ${r.regiao}` : ""}`,
    `Laudista: ${r.laudista_nome ?? (r.laudista_dito ? `"${r.laudista_dito}" (não encontrei no cadastro)` : "não informado")}`,
  ];
  if (r.plantao) linhas.push("Plantão: sim (valor em dobro)");
  if (r.peso_kg) linhas.push(`Peso: ${r.peso_kg} kg`);
  if (r.idade) linhas.push(`Idade: ${r.idade}`);
  if (r.veterinario) linhas.push(`Veterinário: ${r.veterinario}`);
  if (r.observacoes) linhas.push(`Obs.: ${r.observacoes}`);
  if (valor !== null && falta.length === 0) linhas.push(`Valor: ${moeda(valor)}`);

  if (falta.length) {
    linhas.push("", `⚠️ Faltou: ${falta.join(", ")}.`, "Responda só com o que falta (ex.: \"clínica Vetcenter\") ou mande *NÃO* para cancelar.");
  } else {
    linhas.push("", "Responda *SIM* para lançar, *NÃO* para cancelar, ou mande a correção (ex.: \"laudista Bruna\").");
  }
  return linhas.join("\n");
}
