import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { buscarTudo } from "@/lib/paginacao";
import { hojeISO, intervaloMes } from "@/lib/dados";
import { calcularValor, tabelaDaClinica } from "@/lib/precos";
import { mesmoNumero } from "./numero.ts";
import { acharPorNome, comandoSimples } from "./texto.ts";
import { camposFaltando, moeda, rascunhoVazio, textoConfirmacao, type Rascunho } from "./rascunho.ts";
import { extrairAtendimento, type Extracao } from "./extracao.ts";
import { baixarMidia, enviarTexto } from "./meta.ts";
import { transcreverAudio } from "./transcricao.ts";

export type MensagemRecebida = {
  id: string;
  de: string; // número como a Meta entregou
  tipo: string; // text | audio | ...
  texto?: string;
  audioId?: string;
};

const VALIDADE_RASCUNHO_MS = 2 * 60 * 60 * 1000; // 2 horas

const AJUDA = [
  "*Radial Vet* — como lançar um atendimento:",
  "Mande texto ou áudio, por exemplo:",
  "_Vetcenter, hoje, Thor, tutor Douglas, cachorro, 3 projeções, tórax, laudo Marina_",
  "",
  "Eu respondo com o resumo e o valor. Responda *SIM* para lançar, *NÃO* para cancelar, ou mande a correção.",
  "Comandos: *resumo hoje* · *resumo mês*",
].join("\n");

/** Ponto de entrada: processa uma mensagem recebida. Nunca lança erro. */
export async function processarMensagem(msg: MensagemRecebida): Promise<void> {
  try {
    await processar(msg);
  } catch (e) {
    console.error("[whatsapp] erro ao processar:", e instanceof Error ? e.stack ?? e.message : e);
    await enviarTexto(msg.de, "Não consegui processar sua mensagem agora. Tente de novo em instantes ou lance pelo sistema.");
  }
}

async function processar(msg: MensagemRecebida) {
  const db = criarClienteAdmin();

  // A Meta pode reenviar a mesma mensagem: só processa uma vez.
  const { error: dup } = await db.from("whatsapp_mensagens").insert({ id: msg.id });
  if (dup) {
    if (dup.code === "23505") return;
    throw new Error("whatsapp_mensagens: " + dup.message + " (a migração 005 foi rodada?)");
  }

  // Só números cadastrados em Ajustes lançam. Número desconhecido é ignorado em silêncio.
  const { data: autorizados } = await db.from("whatsapp_autorizados").select("numero, usuario_id");
  const dono = (autorizados ?? []).find((a) => mesmoNumero(a.numero as string, msg.de));
  if (!dono) {
    console.warn("[whatsapp] número não autorizado ignorado.");
    return;
  }
  const { data: perfil } = await db.from("perfis").select("ativo").eq("id", dono.usuario_id).maybeSingle();
  if (!perfil?.ativo) return;
  const usuarioId = dono.usuario_id as string;
  const chave = dono.numero as string;

  const [{ data: clinicas }, { data: laudistas }] = await Promise.all([
    db.from("clinicas").select("id, nome").eq("ativo", true).order("nome"),
    db.from("laudistas").select("id, nome").eq("ativo", true).order("nome"),
  ]);
  const listaClinicas = (clinicas ?? []) as { id: string; nome: string }[];
  const listaLaudistas = (laudistas ?? []) as { id: string; nome: string }[];

  // Texto da mensagem (transcreve se for áudio)
  let texto = msg.texto ?? "";
  let veioDeAudio = false;
  if (msg.tipo === "audio") {
    const midia = msg.audioId ? await baixarMidia(msg.audioId) : null;
    const transcrito = midia ? await transcreverAudio(midia.bytes, midia.mime, [...listaClinicas, ...listaLaudistas].map((x) => x.nome)) : null;
    if (!transcrito) {
      await enviarTexto(msg.de, process.env.OPENAI_API_KEY
        ? "Não consegui entender o áudio. Tente de novo ou mande por texto."
        : "Ainda não consigo ouvir áudio (transcrição não configurada). Mande por texto, por favor.");
      return;
    }
    texto = transcrito;
    veioDeAudio = true;
  } else if (msg.tipo !== "text") {
    await enviarTexto(msg.de, "Só entendo texto e áudio. " + AJUDA);
    return;
  }
  if (!texto.trim()) return;

  const hoje = hojeISO();
  const rascunho = await lerRascunho(db, chave);
  const comando = veioDeAudio ? null : comandoSimples(texto);
  // Áudio curto "sim" também vale
  const cmd = comando ?? (veioDeAudio ? comandoSimples(texto) : null);

  if (cmd === "ajuda") return void (await enviarTexto(msg.de, AJUDA));
  if (cmd === "resumo_dia") return void (await enviarTexto(msg.de, await resumo(db, hoje, hoje, `hoje (${hoje.split("-").reverse().join("/")})`)));
  if (cmd === "resumo_mes") {
    const { inicio, fim } = intervaloMes(hoje.slice(0, 7));
    return void (await enviarTexto(msg.de, await resumo(db, inicio, fim, "o mês")));
  }
  if (cmd === "nao") {
    if (rascunho) await db.from("whatsapp_rascunhos").delete().eq("numero", chave);
    return void (await enviarTexto(msg.de, rascunho ? "Cancelado. Nada foi lançado." : "Não há nada pendente para cancelar."));
  }
  if (cmd === "sim") {
    if (!rascunho) return void (await enviarTexto(msg.de, "Não há atendimento pendente. Mande os dados do atendimento (ou *ajuda*)."));
    const falta = camposFaltando(rascunho);
    if (falta.length) return void (await enviarTexto(msg.de, `Ainda falta: ${falta.join(", ")}. Responda com o que falta.`));
    return void (await enviarTexto(msg.de, await lancar(db, rascunho, usuarioId, chave)));
  }

  // Mensagem livre: a IA extrai os campos
  const ext = await extrairAtendimento({
    texto, hoje,
    clinicas: listaClinicas.map((c) => c.nome),
    laudistas: listaLaudistas.map((l) => l.nome),
    rascunho,
  });
  if (!ext) {
    return void (await enviarTexto(msg.de, "Não consegui interpretar a mensagem. Tente de novo ou mande *ajuda*."));
  }
  if (!ext.fala_de_atendimento) return void (await enviarTexto(msg.de, AJUDA));

  const base = rascunho && !ext.novo_atendimento ? rascunho : rascunhoVazio();
  const novo = mesclar(base, ext, listaClinicas, listaLaudistas);
  novo.veio_de_audio = veioDeAudio || base.veio_de_audio;

  await db.from("whatsapp_rascunhos").upsert({ numero: chave, usuario_id: usuarioId, dados: novo, criado_em: new Date().toISOString() });

  const valor = await calcularValorDoRascunho(db, novo);
  const eco = veioDeAudio ? `🎙️ Entendi: _"${texto}"_\n\n` : "";
  await enviarTexto(msg.de, eco + textoConfirmacao(novo, valor, hoje));
}

/** Junta o que a IA achou nesta mensagem ao rascunho (só sobrescreve o que veio preenchido). */
export function mesclar(
  base: Rascunho, e: Extracao,
  clinicas: { id: string; nome: string }[], laudistas: { id: string; nome: string }[],
): Rascunho {
  const r: Rascunho = { ...base };
  const txt = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

  if (txt(e.clinica)) {
    const a = acharPorNome(clinicas, e.clinica);
    if (a.tipo === "ok") { r.clinica_id = a.id; r.clinica_nome = a.nome; r.clinica_dito = null; }
    else { r.clinica_id = null; r.clinica_nome = null; r.clinica_dito = a.tipo === "ambiguo" ? `${e.clinica} (pode ser: ${a.nomes.join(" ou ")})` : e.clinica; }
  }
  if (txt(e.laudista)) {
    const a = acharPorNome(laudistas, e.laudista);
    if (a.tipo === "ok") { r.laudista_id = a.id; r.laudista_nome = a.nome; r.laudista_dito = null; }
    else { r.laudista_id = null; r.laudista_nome = null; r.laudista_dito = e.laudista; }
  }
  if (txt(e.animal)) r.animal = primeiraMaiuscula(txt(e.animal)!);
  if (txt(e.tutor)) r.tutor = txt(e.tutor);
  if (txt(e.especie)) r.especie = txt(e.especie);
  if (e.tipo_exame) r.tipo_exame = e.tipo_exame;
  if (e.projecoes !== null && e.projecoes !== undefined && e.projecoes >= 0) r.projecoes = Math.floor(e.projecoes);
  if (txt(e.regiao)) r.regiao = primeiraMaiuscula(txt(e.regiao)!);
  if (e.plantao !== null && e.plantao !== undefined) r.plantao = e.plantao;
  if (txt(e.data) && /^\d{4}-\d{2}-\d{2}$/.test(e.data!)) r.data = e.data;
  if (e.peso_kg) r.peso_kg = e.peso_kg;
  if (txt(e.idade)) r.idade = txt(e.idade);
  if (txt(e.veterinario)) r.veterinario = txt(e.veterinario);
  if (txt(e.observacoes)) r.observacoes = txt(e.observacoes);
  if (r.tipo_exame === "ecg") r.projecoes = null;
  return r;
}

const primeiraMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

async function lerRascunho(db: SupabaseClient, chave: string): Promise<Rascunho | null> {
  const { data } = await db.from("whatsapp_rascunhos").select("dados, criado_em").eq("numero", chave).maybeSingle();
  if (!data) return null;
  if (Date.now() - new Date(data.criado_em as string).getTime() > VALIDADE_RASCUNHO_MS) {
    await db.from("whatsapp_rascunhos").delete().eq("numero", chave);
    return null;
  }
  return { ...rascunhoVazio(), ...(data.dados as Partial<Rascunho>) };
}

async function calcularValorDoRascunho(db: SupabaseClient, r: Rascunho): Promise<number | null> {
  if (!r.clinica_id) return null;
  if (r.tipo_exame === "raio_x" && !r.projecoes) return null;
  const [{ data: config }, { data: clinica }] = await Promise.all([
    db.from("configuracoes").select("*").eq("id", 1).single(),
    db.from("clinicas").select("*").eq("id", r.clinica_id).single(),
  ]);
  if (!config || !clinica) return null;
  return calcularValor({
    tipo: r.tipo_exame, projecoes: r.projecoes ?? 0, plantao: r.plantao,
    tabela: tabelaDaClinica(config, clinica), multiplicadorPlantao: Number(config.multiplicador_plantao),
  });
}

/** Grava o atendimento (mesmas regras da tela: valor pela tabela da clínica e repasse do laudista). */
async function lancar(db: SupabaseClient, r: Rascunho, usuarioId: string, chave: string): Promise<string> {
  const valor = await calcularValorDoRascunho(db, r);
  if (valor === null) return "Não consegui calcular o valor. Confira clínica e projeções.";
  let valorLaudo = 0;
  if (r.laudista_id) {
    const { data: l } = await db.from("laudistas").select("valor_laudo").eq("id", r.laudista_id).single();
    valorLaudo = Number(l?.valor_laudo ?? 0);
  }
  const agora = new Date().toLocaleTimeString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const { error } = await db.from("atendimentos").insert({
    data: r.data ?? hojeISO(),
    hora: agora,
    clinica_id: r.clinica_id,
    animal_nome: r.animal,
    especie: r.especie,
    idade: r.idade,
    peso_kg: r.peso_kg,
    tutor_nome: r.tutor,
    veterinario_solicitante: r.veterinario,
    tipo_exame: r.tipo_exame,
    regiao: r.tipo_exame === "raio_x" ? r.regiao : null,
    projecoes: r.tipo_exame === "raio_x" ? r.projecoes ?? 0 : 0,
    plantao: r.plantao,
    valor,
    laudista_id: r.laudista_id,
    valor_laudo: valorLaudo,
    observacoes: r.observacoes,
    origem: "whatsapp",
    criado_por: usuarioId,
  });
  if (error) {
    console.error("[whatsapp] erro ao lançar:", error.message);
    return "Não consegui salvar o atendimento. Tente de novo ou lance pelo sistema.";
  }
  await db.from("whatsapp_rascunhos").delete().eq("numero", chave);
  return `✅ Lançado: ${r.animal} · ${r.clinica_nome} · ${moeda(valor)}.\nPode mandar o próximo.`;
}

/** Resumo de um período por comando ("resumo hoje" / "resumo mês"). */
async function resumo(db: SupabaseClient, de: string, ate: string, rotulo: string): Promise<string> {
  const lista = await buscarTudo<{ valor: number; laudo_status: string; clinicas: { nome: string } | null }>((a, b) =>
    db.from("atendimentos").select("valor, laudo_status, clinicas(nome)").gte("data", de).lte("data", ate).order("id").range(a, b) as never,
  );
  if (lista.length === 0) return `Nenhum atendimento em ${rotulo}.`;
  const total = lista.reduce((s, a) => s + Number(a.valor), 0);
  const pendentes = lista.filter((a) => a.laudo_status === "pendente").length;
  const porClinica = new Map<string, { qtd: number; total: number }>();
  for (const a of lista) {
    const k = a.clinicas?.nome ?? "—";
    const g = porClinica.get(k) ?? { qtd: 0, total: 0 };
    g.qtd++; g.total += Number(a.valor);
    porClinica.set(k, g);
  }
  const linhas = [...porClinica.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 12)
    .map(([n, g]) => `• ${n}: ${g.qtd} (${moeda(g.total)})`);
  return [`*Resumo de ${rotulo}*`, `Atendimentos: ${lista.length}`, `Faturado: ${moeda(total)}`, `Laudos pendentes: ${pendentes}`, "", ...linhas].join("\n");
}
