/** Atendimento em construção, guardado até a pessoa responder "sim". */
export type Rascunho = {
  clinica_id: string | null;
  clinica_nome: string | null; // nome cadastrado (quando reconhecido)
  clinica_dito: string | null; // como a pessoa falou (quando não reconhecido)
  animal: string | null;
  tutor: string | null;
  especie: string | null;
  raca: string | null;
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
  clinica_id: null, clinica_nome: null, clinica_dito: null, animal: null, tutor: null, especie: null, raca: null,
  tipo_exame: "raio_x", projecoes: null, regiao: null, plantao: false,
  laudista_id: null, laudista_nome: null, laudista_dito: null, data: null, peso_kg: null, idade: null,
  veterinario: null, observacoes: null, veio_de_audio: false,
});

type Falta = { rotulo: string; exemplo: string };

/**
 * Campos obrigatórios que ainda não foram informados. São os mesmos que a tela "Novo atendimento" exige:
 * clínica, nome, espécie, raça, idade, laudista e (no raio-x) projeções e região. A data é hoje se não for dita.
 */
function faltas(r: Rascunho): Falta[] {
  const f: Falta[] = [];
  if (!r.clinica_id) f.push({ rotulo: r.clinica_dito ? `clínica (não encontrei "${r.clinica_dito}" no cadastro)` : "clínica", exemplo: "clínica Vetcenter" });
  if (!r.animal) f.push({ rotulo: "nome do animal", exemplo: "animal Thor" });
  if (!r.especie) f.push({ rotulo: "espécie", exemplo: "cachorro" });
  if (!r.raca) f.push({ rotulo: "raça", exemplo: "raça Poodle (ou SRD)" });
  if (!r.idade) f.push({ rotulo: "idade", exemplo: "8 anos" });
  if (r.tipo_exame === "raio_x" && !r.projecoes) f.push({ rotulo: "número de projeções", exemplo: "3 projeções" });
  if (r.tipo_exame === "raio_x" && !r.regiao) f.push({ rotulo: "região", exemplo: "região tórax" });
  if (!r.laudista_id) f.push({ rotulo: r.laudista_dito ? `laudista (não encontrei "${r.laudista_dito}" no cadastro)` : "laudista", exemplo: "laudo Marina" });
  return f;
}

/** O que ainda precisa ser informado antes de lançar. */
export const camposFaltando = (r: Rascunho): string[] => faltas(r).map((x) => x.rotulo);

export const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (iso: string) => iso.split("-").reverse().join("/");

/** Nomes cadastrados, para mostrar quando a pessoa falou uma clínica ou laudista que não existe. */
export type OpcoesCadastro = { clinicas: string[]; laudistas: string[] };

/** Resumo do atendimento (campos obrigatórios sempre aparecem; "—" = falta). */
export function linhasResumo(r: Rascunho, hoje: string): string[] {
  const linhas = [
    `*Atendimento* (${dataBR(r.data ?? hoje)}${r.data === null ? ", hoje" : ""})`,
    `Clínica: ${r.clinica_nome ?? "—"}`,
    `Animal: ${r.animal ?? "—"}`,
    `Espécie: ${r.especie ?? "—"} · Raça: ${r.raca ?? "—"} · Idade: ${r.idade ?? "—"}`,
    `Tutor: ${r.tutor ?? "não informado"}`,
    r.tipo_exame === "ecg"
      ? "Exame: ECG"
      : `Exame: Raio-X · ${r.projecoes ?? "—"} projeç${r.projecoes === 1 ? "ão" : "ões"} · Região: ${r.regiao ?? "—"}`,
    `Laudista: ${r.laudista_nome ?? (r.laudista_dito ? `"${r.laudista_dito}" (não encontrei no cadastro)` : "—")}`,
  ];
  if (r.plantao) linhas.push("Plantão: sim (valor em dobro)");
  if (r.peso_kg) linhas.push(`Peso: ${r.peso_kg} kg`);
  if (r.veterinario) linhas.push(`Veterinário: ${r.veterinario}`);
  if (r.observacoes) linhas.push(`Obs.: ${r.observacoes}`);
  return linhas;
}

/** Texto de confirmação enviado pelo WhatsApp/Telegram. */
export function textoConfirmacao(r: Rascunho, valor: number | null, hoje: string, opcoes?: OpcoesCadastro): string {
  const falta = faltas(r);
  const linhas = linhasResumo(r, hoje);
  if (valor !== null && falta.length === 0) linhas.push(`Valor: ${moeda(valor)}`);

  if (falta.length) {
    linhas.push("", "⚠️ *Ainda falta informar* (obrigatório):", ...falta.map((x) => `• ${x.rotulo}`));
    // clínica ou laudista que não existe: mostra as opções cadastradas
    if (!r.clinica_id && r.clinica_dito && opcoes?.clinicas.length) linhas.push("", `Clínicas cadastradas: ${opcoes.clinicas.join(", ")}.`);
    if (!r.laudista_id && r.laudista_dito && opcoes?.laudistas.length) linhas.push("", `Laudistas cadastrados: ${opcoes.laudistas.join(", ")}.`);
    linhas.push(
      "",
      `Mande o que falta por texto ou áudio, tudo junto ou por partes. Ex.: _${falta.slice(0, 3).map((x) => x.exemplo).join(", ")}_`,
      "Para trocar algo já informado, é só falar de novo. Toque em *Editar* se precisar de ajuda ou em *Cancelar* para descartar.",
    );
  } else {
    linhas.push("", "Responda *SIM* para lançar, ou mande o que quer corrigir/acrescentar (ex.: \"laudista Bruna\", \"peso 9,4 kg\"). Toque em *Editar* para ver as opções.");
  }
  return linhas.join("\n");
}

/** Explica como corrigir ou acrescentar algo no atendimento em andamento (botão "Editar"). */
export function textoEditar(r: Rascunho, hoje: string): string {
  return [
    ...linhasResumo(r, hoje),
    "",
    "✏️ *O que quer mudar ou acrescentar?* Mande só isso, por texto ou áudio. Exemplos:",
    "• _clínica Petlar_ · _data ontem_ · _animal Mel_",
    "• _espécie gato_ · _raça Persa_ · _idade 3 anos_ · _peso 4,2 kg_",
    "• _ECG_ ou _raio-x, 2 projeções, região abdômen_",
    "• _plantão_ · _laudista Marina_ · _tutor Ana_ · _veterinário Dr. Paulo_",
    "• _observação: animal agitado_",
  ].join("\n");
}
