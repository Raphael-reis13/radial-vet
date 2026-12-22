import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { buscarTudo } from "@/lib/paginacao";
import { hojeISO, intervaloMes, type Config } from "@/lib/dados";
import { somarMeses } from "@/lib/datas";
import { carregarCategoriasExtras, CATEGORIAS_DESPESA, iconeCategoria, totaisDespesas, type Despesa } from "@/lib/despesas";
import { carregarPrevia, nomeArquivo, nomeMes, STATUS_FECHAMENTO } from "@/lib/fechamento";
import { estimarDoPeriodo } from "@/lib/imposto-dados";
import { gerarPdfFechamento } from "@/lib/pdf-fechamento";
import { lerFormas } from "@/lib/forma-cobranca";
import { FORMAS_PAGAMENTO } from "@/lib/pagamento";
import { contasUsadas } from "@/lib/contas";
import { calcularValor, tabelaDaClinica } from "@/lib/precos";
import { comparar, percentual, separarRecebido } from "@/lib/resumo";
import { mesmoNumero } from "./numero.ts";
import {
  acharPorNome, comandoLaudo, comandoPagamento, comandoPagarDespesa, comandoResumoClinica,
  comandoResumoDespesas, comandoSimples, comandoUltimos, confirmaCriarCategoria, detalhesPagamento, type ComandoPagamento,
} from "./texto.ts";
import { camposFaltando, moeda, rascunhoVazio, textoConfirmacao, textoEditar, type Rascunho } from "./rascunho.ts";
import {
  camposFaltandoDespesa, ehRascunhoDespesa, mesclarDespesa, rascunhoDespesaVazio,
  textoConfirmacaoDespesa, textoEditarDespesa, type RascunhoDespesa,
} from "./rascunho-despesa.ts";
import { extrairAtendimento, type Extracao } from "./extracao.ts";
import { baixarMidia, enviarTexto } from "./meta.ts";
import { transcreverAudio, transcricaoConfigurada } from "./transcricao.ts";

/** Mensagem do WhatsApp (como a Meta entregou). */
export type MensagemRecebida = {
  id: string;
  de: string; // número como a Meta entregou
  tipo: string; // text | audio | ...
  texto?: string;
  audioId?: string;
};

/** Botão de resposta rápida (Telegram). `dado` volta como se a pessoa tivesse escrito aquele texto. */
export type Botao = { texto: string; dado: string };

/**
 * Onde a conversa acontece. O WhatsApp e o Telegram só mudam aqui (como enviar, como baixar o áudio,
 * quem é o usuário); a conversa em si (`conversar`) é a mesma.
 */
export type Canal = {
  origem: "whatsapp" | "telegram";
  /** Chave do rascunho deste chat (um rascunho por chat). */
  chave: string;
  usuarioId: string;
  enviar: (texto: string, botoes?: Botao[][]) => Promise<void>;
  baixarAudio: () => Promise<{ bytes: ArrayBuffer; mime: string } | null>;
  /** Envia um PDF no chat. Só o Telegram tem (o WhatsApp responde só com texto). */
  enviarArquivo?: (bytes: Uint8Array, nome: string, legenda?: string) => Promise<boolean>;
};

export type Entrada = { tipo: string; texto?: string };

const VALIDADE_RASCUNHO_MS = 2 * 60 * 60 * 1000; // 2 horas
const LIMITE_DESFAZER_MS = 24 * 60 * 60 * 1000; // só dá para desfazer pelo bot em até 24 h

const EXEMPLO = "_Vetcenter, hoje, Thor, tutor Douglas, cachorro, Poodle, 8 anos, 3 projeções, tórax, laudo Marina_";
const EXEMPLO_DESPESA = "_despesa 250 combustível posto Shell hoje_ ou _despesa 500 parcela contabilidade dia 31/12, repetir 5 meses, já paga_";

export function textoAjuda(origem: Canal["origem"]): string {
  return [
    "*Radial Vet* — como lançar um atendimento:",
    "Mande texto ou áudio, por exemplo:",
    EXEMPLO,
    "",
    "*Despesas (texto ou áudio):* mande os dados da despesa, por exemplo:",
    EXEMPLO_DESPESA,
    "Obrigatórios: *descrição*, *valor* e *categoria* (a data assume hoje se não falar; a situação padrão é *A pagar*, ou diga _já paga_). Se a categoria ainda não existir, eu mostro as cadastradas e deixo você escolher ou criar a nova antes de lançar. Também dá para repetir pelos próximos meses e *Editar* antes de confirmar.",
    "Para marcar como paga depois: _marcar como paga a despesa 5_ (ou _despesas 5 e 6 pagas_ / _despesa 5 a pagar_).",
    "",
    "*Últimos lançamentos:* _últimos 10 atendimentos_ · _últimas 10 despesas_ (até 30; em despesas mostra só até a data de hoje).",
    "",
    "*Laudo enviado:* mande (texto ou áudio) _enviei o laudo do atendimento 15_. Vários de uma vez: _enviei os laudos dos atendimentos 15, 16 e 17_. Para voltar: _laudo do atendimento 15 pendente_. O número (Nº) aparece na lista de atendimentos e na mensagem de lançamento.",
    "",
    `*Pagamento:* _atendimento 15 pago em Pix na conta Nubank dia 10/12_. Obrigatórios: *forma* (${FORMAS_PAGAMENTO.join(", ")}) e *data* (hoje, ontem, dia 10, 10/12...). A conta é opcional. Vários: _atendimentos 15 e 16 pagos no boleto hoje_. Para voltar: _atendimento 15 em aberto_.`,
    "",
    "*Resumo da clínica (com PDF):* _resumo da clínica AmiPets_ (até hoje). Outro mês: _fechamento da Vetcenter mês passado_ ou _cobrança da Petlar em outubro_. Mostra total, pago e pendente" + (origem === "telegram" ? " e manda o PDF." : "; o PDF você baixa pelo sistema."),
    "",
    "No atendimento, campos obrigatórios: clínica, animal, espécie, raça, idade, laudista e, no raio-x, projeções e região. Se faltar algo, eu peço.",
    "Eu respondo com o resumo. Responda *SIM* para lançar, *NÃO* para cancelar, ou mande a correção (ou toque em *Editar*).",
    origem === "telegram"
      ? "Comandos: /resumo (hoje) · /mes (mês com lucro previsto) · /despesas (mês ou _despesas mês passado_) · /desfazer · /cancelar · /ajuda"
      : "Comandos: *resumo hoje* · *resumo mês* · *despesas* · *desfazer*",
  ].join("\n");
}

/** WhatsApp — ponto de entrada: processa uma mensagem recebida. Nunca lança erro. */
export async function processarMensagem(msg: MensagemRecebida): Promise<void> {
  try {
    await processarWhatsapp(msg);
  } catch (e) {
    console.error("[whatsapp] erro ao processar:", e instanceof Error ? e.stack ?? e.message : e);
    await enviarTexto(msg.de, "Não consegui processar sua mensagem agora. Tente de novo em instantes ou lance pelo sistema.");
  }
}

async function processarWhatsapp(msg: MensagemRecebida) {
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

  await conversar(db, {
    origem: "whatsapp",
    chave: dono.numero as string,
    usuarioId: dono.usuario_id as string,
    enviar: (t) => enviarTexto(msg.de, t),
    baixarAudio: () => (msg.audioId ? baixarMidia(msg.audioId) : Promise.resolve(null)),
  }, { tipo: msg.tipo, texto: msg.texto });
}

/** A conversa em si, igual para qualquer canal: transcreve, interpreta, pede confirmação e lança. */
export async function conversar(db: SupabaseClient, canal: Canal, entrada: Entrada): Promise<void> {
  const { usuarioId, chave } = canal;
  const enviar = canal.enviar;

  const [{ data: clinicas }, { data: laudistas }, extrasCat] = await Promise.all([
    db.from("clinicas").select("id, nome").eq("ativo", true).order("nome"),
    db.from("laudistas").select("id, nome").eq("ativo", true).order("nome"),
    carregarCategoriasExtras(db),
  ]);
  const listaClinicas = (clinicas ?? []) as { id: string; nome: string }[];
  const listaLaudistas = (laudistas ?? []) as { id: string; nome: string }[];
  const listaCategorias = [...new Set([...CATEGORIAS_DESPESA.slice(0, -1), ...extrasCat, "Outros"])];

  // Texto da mensagem (transcreve se for áudio)
  let texto = entrada.texto ?? "";
  let veioDeAudio = false;
  if (entrada.tipo === "audio") {
    const midia = await canal.baixarAudio();
    const dicas = [...listaClinicas.map((x) => x.nome), ...listaLaudistas.map((x) => x.nome), ...listaCategorias];
    const transcrito = midia ? await transcreverAudio(midia.bytes, midia.mime, dicas) : null;
    if (!transcrito) {
      await enviar(transcricaoConfigurada()
        ? "Não consegui entender o áudio. Tente de novo ou mande por texto."
        : "Ainda não consigo ouvir áudio (transcrição não configurada). Mande por texto, por favor.");
      return;
    }
    texto = transcrito;
    veioDeAudio = true;
  } else if (entrada.tipo !== "text") {
    await enviar("Só entendo texto e áudio. " + textoAjuda(canal.origem));
    return;
  }
  if (!texto.trim()) return;

  const hoje = hojeISO();

  // Botões "Desfazer" de um lançamento (atendimento, despesa única ou série de despesas)
  const botaoDesfazer = texto.match(/^desfazer:([\w-]{8,64})$/);
  if (botaoDesfazer) return void (await enviar(await desfazer(db, usuarioId, botaoDesfazer[1])));
  const botaoDesfDesp = texto.match(/^desf_d:([\w-]{8,64})$/);
  if (botaoDesfDesp) return void (await enviar(await desfazerDespesa(db, usuarioId, { id: botaoDesfDesp[1] })));
  const botaoDesfSerie = texto.match(/^desf_s:([\w-]{8,64})$/);
  if (botaoDesfSerie) return void (await enviar(await desfazerDespesa(db, usuarioId, { serieId: botaoDesfSerie[1] })));

  const rascunhoAtivo = await lerRascunho(db, chave);
  const rascunhoAtend = rascunhoAtivo?.tipo === "atendimento" ? rascunhoAtivo.dados : null;
  const rascunhoDesp = rascunhoAtivo?.tipo === "despesa" ? rascunhoAtivo.dados : null;

  // Botões rápidos da despesa: escolher categoria existente ("cat:0") ou confirmar criação da nova ("criar_cat")
  if (rascunhoDesp) {
    const btCat = texto.match(/^cat:(\d{1,2})$/);
    if (btCat) {
      const escolhida = listaCategorias[Number(btCat[1])];
      if (escolhida) {
        const atualizado: RascunhoDespesa = { ...rascunhoDesp, categoria: escolhida, categoria_sugerida: null, categoria_nova: false };
        await salvarRascunho(db, chave, usuarioId, atualizado);
        return void (await enviar(textoConfirmacaoDespesa(atualizado, hoje, listaCategorias), botoesDaDespesa(atualizado, listaCategorias)));
      }
    }
    if ((texto === "criar_cat" || confirmaCriarCategoria(texto)) && rascunhoDesp.categoria_sugerida && !rascunhoDesp.categoria) {
      const atualizado: RascunhoDespesa = {
        ...rascunhoDesp,
        categoria: rascunhoDesp.categoria_sugerida,
        categoria_sugerida: null,
        categoria_nova: true,
      };
      await salvarRascunho(db, chave, usuarioId, atualizado);
      return void (await enviar(textoConfirmacaoDespesa(atualizado, hoje, listaCategorias), botoesDaDespesa(atualizado, listaCategorias)));
    }
  }

  // Um áudio curto dizendo "sim" também vale
  const cmd = comandoSimples(texto);

  // Pagamento que ficou faltando forma/data: a próxima mensagem completa (ex.: "Pix", "hoje", "conta Nubank")
  const pendente = await lerPagamentoPendente(db, chave + SUFIXO_PAGAMENTO);
  if (pendente && cmd !== "nao" && cmd !== "ajuda" && cmd !== "desfazer" && cmd !== "resumo_despesas"
    && !comandoPagamento(texto, hoje) && !comandoLaudo(texto) && !comandoResumoClinica(texto, listaClinicas, hoje)
    && !comandoResumoDespesas(texto, hoje) && !comandoUltimos(texto) && !comandoPagarDespesa(texto)) {
    const d = detalhesPagamento(texto, hoje, await contasUsadas(db));
    if (d.forma || d.data || d.conta) {
      const r = await mudarPagamento(db, {
        ...pendente, forma: d.forma ?? pendente.forma, data: d.data ?? pendente.data, conta: d.conta ?? pendente.conta,
      }, hoje, { chave: chave + SUFIXO_PAGAMENTO, usuarioId });
      return void (await enviar(r.texto, r.voltar));
    }
  }

  if (cmd === "ajuda") return void (await enviar(textoAjuda(canal.origem)));
  if (cmd === "resumo_dia") return void (await enviar(await resumo(db, hoje, hoje, `hoje (${hoje.split("-").reverse().join("/")})`)));
  if (cmd === "resumo_mes") {
    const mesAtual = hoje.slice(0, 7);
    const { inicio, fim } = intervaloMes(mesAtual);
    return void (await enviar(await resumo(db, inicio, fim, nomeMes(mesAtual))));
  }
  if (cmd === "resumo_despesas") return void (await enviar(await resumoDespesas(db, hoje.slice(0, 7))));
  if (cmd === "desfazer") return void (await enviar(await desfazerUltimo(db, usuarioId, chave)));
  if (cmd === "nao") {
    if (pendente) await db.from("whatsapp_rascunhos").delete().eq("numero", chave + SUFIXO_PAGAMENTO);
    if (rascunhoAtivo) await db.from("whatsapp_rascunhos").delete().eq("numero", chave);
    return void (await enviar(rascunhoAtivo || pendente ? "Cancelado. Nada foi lançado." : "Não há nada pendente para cancelar."));
  }
  if (cmd === "editar") {
    if (rascunhoDesp) return void (await enviar(textoEditarDespesa(rascunhoDesp, hoje, listaCategorias), botoesDaDespesa(rascunhoDesp, listaCategorias)));
    if (rascunhoAtend) return void (await enviar(textoEditar(rascunhoAtend, hoje), botoesDoRascunho(rascunhoAtend)));
    return void (await enviar("Não há lançamento em andamento para editar. Mande os dados de um atendimento ou despesa (ou /ajuda)."));
  }
  if (cmd === "sim") {
    if (rascunhoDesp) {
      const falta = camposFaltandoDespesa(rascunhoDesp);
      if (falta.length) {
        return void (await enviar(textoConfirmacaoDespesa(rascunhoDesp, hoje, listaCategorias), botoesDaDespesa(rascunhoDesp, listaCategorias)));
      }
      const r = await lancarDespesa(db, rascunhoDesp, canal);
      return void (await enviar(r.texto, r.desfazerDado ? [[{ texto: "↩️ Desfazer", dado: r.desfazerDado }]] : undefined));
    }
    if (!rascunhoAtend) return void (await enviar("Não há lançamento pendente. Mande os dados de um atendimento ou despesa (ou /ajuda)."));
    const falta = camposFaltando(rascunhoAtend);
    if (falta.length) {
      return void (await enviar(
        textoConfirmacao(rascunhoAtend, null, hoje, { clinicas: listaClinicas.map((c) => c.nome), laudistas: listaLaudistas.map((l) => l.nome) }),
        botoesDoRascunho(rascunhoAtend),
      ));
    }
    const r = await lancar(db, rascunhoAtend, canal);
    return void (await enviar(r.texto, r.id ? [[{ texto: "↩️ Desfazer", dado: `desfazer:${r.id}` }]] : undefined));
  }

  // Se falta só escolher uma categoria existente na despesa, aceita o nome direto sem gastar chamada de IA
  if (rascunhoDesp && !rascunhoDesp.categoria) {
    const achada = acharPorNome(listaCategorias.map((c) => ({ id: c, nome: c })), texto);
    if (achada.tipo === "ok") {
      const atualizado: RascunhoDespesa = { ...rascunhoDesp, categoria: achada.nome, categoria_sugerida: null, categoria_nova: false };
      await salvarRascunho(db, chave, usuarioId, atualizado);
      return void (await enviar(textoConfirmacaoDespesa(atualizado, hoje, listaCategorias), botoesDaDespesa(atualizado, listaCategorias)));
    }
  }

  // "Enviei o laudo do atendimento 15": muda o laudo para enviado (ou pendente) sem passar pela IA
  const laudo = comandoLaudo(texto);
  if (laudo) {
    const r = await marcarLaudos(db, laudo.numeros, laudo.status);
    return void (await enviar(r.texto, r.voltar));
  }

  // "Atendimento 15 pago em Pix na conta X dia 10/12" / "atendimento 15 em aberto"
  const pgPrimeiro = comandoPagamento(texto, hoje);
  if (pgPrimeiro) {
    const pg = pgPrimeiro.tipo === "pago" ? (comandoPagamento(texto, hoje, await contasUsadas(db)) ?? pgPrimeiro) : pgPrimeiro;
    const r = await mudarPagamento(db, pg, hoje, { chave: chave + SUFIXO_PAGAMENTO, usuarioId });
    return void (await enviar(r.texto, r.voltar));
  }

  // "Resumo da clínica AmiPets" (com PDF no Telegram)
  const pedidoClinica = comandoResumoClinica(texto, listaClinicas, hoje);
  if (pedidoClinica) return void (await resumoDaClinica(db, canal, pedidoClinica.achado, pedidoClinica.mes, hoje, listaClinicas.map((c) => c.nome)));

  // "Despesas mês passado", "despesas de outubro", "resumo de despesas"
  const pedidoDesp = comandoResumoDespesas(texto, hoje);
  if (pedidoDesp) return void (await enviar(await resumoDespesas(db, pedidoDesp.mes)));

  // "Últimos 10 atendimentos", "últimas 15 despesas"
  const ultimos = comandoUltimos(texto);
  if (ultimos) {
    const resp = ultimos.alvo === "atendimentos"
      ? await ultimosAtendimentos(db, ultimos.quantidade, ultimos.limitado)
      : await ultimasDespesas(db, hoje, ultimos.quantidade, ultimos.limitado);
    return void (await enviar(resp));
  }

  // "Marcar como paga a despesa 5", "despesas 5 e 6 pagas", "despesa 5 a pagar"
  const pgDesp = comandoPagarDespesa(texto);
  if (pgDesp) {
    const r = await marcarDespesasPagas(db, pgDesp.numeros, pgDesp.pago);
    return void (await enviar(r.texto, r.voltar));
  }

  // Mensagem livre: a IA extrai os campos (atendimento ou despesa)
  const faltandoAtual = rascunhoDesp
    ? camposFaltandoDespesa(rascunhoDesp)
    : rascunhoAtend
      ? camposFaltando(rascunhoAtend)
      : undefined;
  const ext = await extrairAtendimento({
    texto, hoje,
    clinicas: listaClinicas.map((c) => c.nome),
    laudistas: listaLaudistas.map((l) => l.nome),
    categorias: listaCategorias,
    rascunho: rascunhoAtivo?.dados ?? null,
    tipoRascunho: rascunhoAtivo?.tipo ?? null,
    faltando: faltandoAtual,
  });
  if (!ext) {
    return void (await enviar("Não consegui interpretar a mensagem. Tente de novo ou mande /ajuda."));
  }

  const eco = veioDeAudio ? `🎙️ Entendi: _"${texto}"_\n\n` : "";

  if (ext.fala_de_despesa) {
    const base = rascunhoDesp && !ext.nova_despesa ? rascunhoDesp : rascunhoDespesaVazio();
    const novo = mesclarDespesa(base, ext, listaCategorias);
    novo.veio_de_audio = veioDeAudio || base.veio_de_audio;
    await salvarRascunho(db, chave, usuarioId, novo);
    return void (await enviar(
      eco + textoConfirmacaoDespesa(novo, hoje, listaCategorias),
      botoesDaDespesa(novo, listaCategorias),
    ));
  }

  if (!ext.fala_de_atendimento) return void (await enviar(textoAjuda(canal.origem)));

  const base = rascunhoAtend && !ext.novo_atendimento ? rascunhoAtend : rascunhoVazio();
  const novo = mesclar(base, ext, listaClinicas, listaLaudistas);
  novo.veio_de_audio = veioDeAudio || base.veio_de_audio;

  await salvarRascunho(db, chave, usuarioId, novo);

  const valor = await calcularValorDoRascunho(db, novo);
  await enviar(
    eco + textoConfirmacao(novo, valor, hoje, { clinicas: listaClinicas.map((c) => c.nome), laudistas: listaLaudistas.map((l) => l.nome) }),
    botoesDoRascunho(novo),
  );
}

/** Botões sob o resumo do atendimento: Lançar só aparece quando está tudo preenchido; Editar e Cancelar sempre. */
function botoesDoRascunho(r: Rascunho): Botao[][] {
  const completo = camposFaltando(r).length === 0;
  const linha: Botao[] = [];
  if (completo) linha.push({ texto: "✅ Lançar", dado: "sim" });
  linha.push({ texto: "✏️ Editar", dado: "editar" }, { texto: "❌ Cancelar", dado: "nao" });
  return [linha];
}

const encurtar = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max - 1) + "…");

/** Botões sob o resumo da despesa: atalhos de categoria quando falta/é nova + Lançar (se completo), Editar e Cancelar. */
function botoesDaDespesa(r: RascunhoDespesa, categorias: string[]): Botao[][] {
  const linhas: Botao[][] = [];
  if (!r.categoria) {
    if (r.categoria_sugerida) {
      linhas.push([{ texto: `➕ Criar e usar "${encurtar(r.categoria_sugerida, 24)}"`, dado: "criar_cat" }]);
    }
    const visiveis = categorias.slice(0, 8);
    for (let i = 0; i < visiveis.length; i += 2) {
      const par: Botao[] = [{ texto: `${iconeCategoria(visiveis[i])} ${encurtar(visiveis[i], 20)}`, dado: `cat:${i}` }];
      if (visiveis[i + 1]) par.push({ texto: `${iconeCategoria(visiveis[i + 1])} ${encurtar(visiveis[i + 1], 20)}`, dado: `cat:${i + 1}` });
      linhas.push(par);
    }
  }
  const acoes: Botao[] = [];
  if (camposFaltandoDespesa(r).length === 0) acoes.push({ texto: "✅ Lançar", dado: "sim" });
  acoes.push({ texto: "✏️ Editar", dado: "editar" }, { texto: "❌ Cancelar", dado: "nao" });
  linhas.push(acoes);
  return linhas;
}

/** Muda o status do laudo de atendimentos pelo número ("enviei o laudo do atendimento 15"). */
async function marcarLaudos(db: SupabaseClient, numeros: number[], status: "enviado" | "pendente"): Promise<{ texto: string; voltar?: Botao[][] }> {
  const { data, error } = await db.from("atendimentos")
    .select("id, numero, animal_nome, laudo_status, clinicas(nome)").in("numero", numeros);
  if (error) {
    console.error("[laudo] erro:", error.message);
    return { texto: "Não consegui consultar os atendimentos agora. Tente de novo ou use o sistema." };
  }
  const achados = (data ?? []) as unknown as { id: string; numero: number; animal_nome: string; laudo_status: string; clinicas: { nome: string } | null }[];
  const descricao = (a: { numero: number; animal_nome: string; clinicas: { nome: string } | null }) => `Nº ${a.numero} · ${a.animal_nome} · ${a.clinicas?.nome ?? "—"}`;

  const mudar = achados.filter((a) => a.laudo_status !== status);
  const jaEstavam = achados.filter((a) => a.laudo_status === status);
  const naoAchei = numeros.filter((n) => !achados.some((a) => a.numero === n));

  if (mudar.length > 0) {
    const { error: erroUp } = await db.from("atendimentos")
      .update({ laudo_status: status, laudo_data: status === "enviado" ? hojeISO() : null })
      .in("id", mudar.map((a) => a.id));
    if (erroUp) {
      console.error("[laudo] erro ao atualizar:", erroUp.message);
      return { texto: "Não consegui atualizar o laudo agora. Tente de novo ou use o sistema." };
    }
  }

  const linhas: string[] = [];
  if (mudar.length) linhas.push(status === "enviado" ? "📨 *Laudo marcado como enviado:*" : "↩️ *Laudo voltou para pendente:*", ...mudar.map((a) => `• ${descricao(a)}`));
  if (jaEstavam.length) linhas.push(`Já estava como ${status}: ${jaEstavam.map((a) => `Nº ${a.numero}`).join(", ")}.`);
  if (naoAchei.length) linhas.push(`⚠️ Não encontrei o atendimento ${naoAchei.map((n) => `Nº ${n}`).join(", ")}. Confira o número na lista de atendimentos.`);

  const voltar: Botao[][] | undefined = mudar.length === 1
    ? [[{ texto: status === "enviado" ? "↩️ Voltar para pendente" : "📨 Marcar como enviado", dado: `laudo do atendimento ${mudar[0].numero} ${status === "enviado" ? "pendente" : "enviado"}` }]]
    : undefined;
  return { texto: linhas.join("\n"), voltar };
}

/** Marca atendimentos como pagos (com forma, data e conta) ou volta para em aberto, pelo número. */
const SUFIXO_PAGAMENTO = "#pg";

/** Pagamento que o usuário começou a registrar e ainda falta forma ou data (guardado como rascunho por 2 horas). */
async function lerPagamentoPendente(db: SupabaseClient, chave: string): Promise<Extract<ComandoPagamento, { tipo: "pago" }> | null> {
  const { data } = await db.from("whatsapp_rascunhos").select("dados, criado_em").eq("numero", chave).maybeSingle();
  if (!data) return null;
  if (Date.now() - new Date(data.criado_em as string).getTime() > VALIDADE_RASCUNHO_MS) {
    await db.from("whatsapp_rascunhos").delete().eq("numero", chave);
    return null;
  }
  return data.dados as Extract<ComandoPagamento, { tipo: "pago" }>;
}

async function mudarPagamento(db: SupabaseClient, cmd: ComandoPagamento, hoje: string, pend: { chave: string; usuarioId: string }): Promise<{ texto: string; voltar?: Botao[][] }> {
  const lista = cmd.numeros.map((n) => `${n}`).join(" e ");
  if (cmd.tipo === "pago") {
    const falta: string[] = [];
    if (!cmd.forma) falta.push("a *forma de pagamento*");
    if (!cmd.data) falta.push("a *data do pagamento*");
    if (falta.length) {
      // guarda o que já foi dito; a próxima mensagem só precisa trazer o que falta
      await db.from("whatsapp_rascunhos").upsert({ numero: pend.chave, usuario_id: pend.usuarioId, dados: cmd, criado_em: new Date().toISOString() });
      const contas = await contasUsadas(db);
      const anotado = [`atendimento ${lista}`, cmd.forma, cmd.data ? cmd.data.split("-").reverse().join("/") : null, cmd.conta ? `conta ${cmd.conta}` : null].filter(Boolean).join(" · ");
      const botoes: Botao[][] = [];
      if (!cmd.forma) botoes.push(FORMAS_PAGAMENTO.slice(0, 6).map((f) => ({ texto: f, dado: f })));
      if (!cmd.data) botoes.push([{ texto: "Hoje", dado: "hoje" }, { texto: "Ontem", dado: "ontem" }]);
      botoes.push([{ texto: "❌ Cancelar", dado: "cancelar" }]);
      return { texto: [
        `📝 Já anotei: ${anotado}.`,
        `Falta ${falta.join(" e ")}. Mande só isso (texto ou áudio), ou toque num botão.`,
        !cmd.forma ? `Formas: ${FORMAS_PAGAMENTO.join(", ")}.` : "",
        !cmd.data ? "Data: hoje, ontem, dia 10 ou 10/12." : "",
        !cmd.conta ? (contas.length ? `Conta (opcional): ${contas.join(", ")}.` : "A conta que recebeu é opcional.") : "",
      ].filter(Boolean).join("\n"), voltar: botoes };
    }
    if (cmd.data! > hoje) return { texto: "A data do pagamento não pode ser no futuro. Confira e mande de novo (ex.: hoje, ontem ou 10/12)." };
    await db.from("whatsapp_rascunhos").delete().eq("numero", pend.chave);
  }

  const { data, error } = await db.from("atendimentos")
    .select("id, numero, animal_nome, valor, status_cobranca, fechamento_id, pago_via_fechamento, clinicas(nome)").in("numero", cmd.numeros);
  if (error) {
    console.error("[pagamento] erro:", error.message);
    return { texto: "Não consegui consultar os atendimentos agora. Tente de novo ou use o sistema." };
  }
  type Linha = { id: string; numero: number; animal_nome: string; valor: number; status_cobranca: string; fechamento_id: string | null; pago_via_fechamento: boolean; clinicas: { nome: string } | null };
  const achados = (data ?? []) as unknown as Linha[];
  const desc = (a: Linha) => `• Nº ${a.numero} · ${a.animal_nome} · ${a.clinicas?.nome ?? "—"} · ${moeda(Number(a.valor))}`;
  const naoAchei = cmd.numeros.filter((n) => !achados.some((a) => a.numero === n));
  const linhas: string[] = [];
  let voltar: Botao[][] | undefined;

  if (cmd.tipo === "pago") {
    const mudar = achados.filter((a) => a.status_cobranca !== "pago");
    const jaPagos = achados.filter((a) => a.status_cobranca === "pago");
    if (mudar.length) {
      const { error: erroUp } = await db.from("atendimentos").update({
        status_cobranca: "pago", pago_via_fechamento: false,
        data_pagamento: cmd.data, forma_pagamento: cmd.forma, conta_recebimento: cmd.conta,
      }).in("id", mudar.map((a) => a.id));
      if (erroUp) {
        console.error("[pagamento] erro ao atualizar:", erroUp.message);
        return { texto: "Não consegui registrar o pagamento agora. Tente de novo ou use o sistema." };
      }
      const detalhe = [cmd.forma, cmd.conta ? `conta ${cmd.conta}` : null, cmd.data!.split("-").reverse().join("/")].filter(Boolean).join(" · ");
      linhas.push(`✅ *Marcado como pago* (${detalhe}):`, ...mudar.map(desc));
      if (mudar.length > 1) linhas.push(`Total: ${moeda(mudar.reduce((s, a) => s + Number(a.valor), 0))}`);
      if (mudar.length === 1) voltar = [[{ texto: "↩️ Voltar para em aberto", dado: `atendimento ${mudar[0].numero} em aberto` }]];
    }
    if (jaPagos.length) linhas.push(`Já estava pago: ${jaPagos.map((a) => `Nº ${a.numero}`).join(", ")} (para trocar a forma, edite no sistema).`);
  } else {
    const mudar = achados.filter((a) => a.status_cobranca === "pago" && !a.pago_via_fechamento);
    const viaFechamento = achados.filter((a) => a.status_cobranca === "pago" && a.pago_via_fechamento);
    const jaAbertos = achados.filter((a) => a.status_cobranca !== "pago");
    for (const a of mudar) {
      let status = "aberto";
      if (a.fechamento_id) {
        const { data: f } = await db.from("fechamentos").select("status").eq("id", a.fechamento_id).maybeSingle();
        status = f?.status === "nf_emitida" ? "nf_emitida" : "fechado";
      }
      await db.from("atendimentos").update({
        status_cobranca: status, data_pagamento: null, forma_pagamento: null, conta_recebimento: null, obs_pagamento: null, pago_via_fechamento: false,
      }).eq("id", a.id);
    }
    if (mudar.length) linhas.push("↩️ *Voltou para em aberto:*", ...mudar.map(desc));
    if (viaFechamento.length) linhas.push(`⚠️ Nº ${viaFechamento.map((a) => a.numero).join(", ")} foi quitado junto com o fechamento: para desfazer, mude o status do fechamento no sistema.`);
    if (jaAbertos.length) linhas.push(`Já estava em aberto: ${jaAbertos.map((a) => `Nº ${a.numero}`).join(", ")}.`);
  }
  if (naoAchei.length) linhas.push(`⚠️ Não encontrei o atendimento ${naoAchei.map((n) => `Nº ${n}`).join(", ")}. Confira o número na lista de atendimentos.`);
  return { texto: linhas.join("\n"), voltar };
}

/** Relatório de cobrança de uma clínica no mês (até hoje, se for o mês atual): resumo em texto e PDF quando o canal aceita. */
async function resumoDaClinica(db: SupabaseClient, canal: Canal, achado: ReturnType<typeof acharPorNome>, mes: string, hoje: string, nomes: string[]): Promise<void> {
  if (achado.tipo === "nenhum") {
    return void (await canal.enviar(`Não encontrei essa clínica. Cadastradas: ${nomes.join(", ")}.\nExemplo: _resumo da clínica ${nomes[0] ?? "Vetcenter"}_`));
  }
  if (achado.tipo === "ambiguo") {
    return void (await canal.enviar(`Qual clínica? Encontrei: ${achado.nomes.join(", ")}. Mande de novo com o nome completo.`));
  }
  let dados;
  try {
    dados = await carregarPrevia(achado.id, mes, db);
  } catch (e) {
    console.error("[resumo clinica] erro:", e instanceof Error ? e.message : e);
  }
  if (!dados) return void (await canal.enviar("Não consegui montar o resumo agora. Tente de novo ou use o sistema."));

  const p = dados.pagamento;
  const periodo = mes === hoje.slice(0, 7) ? `${nomeMes(mes)} (até hoje, ${hoje.split("-").reverse().join("/")})` : nomeMes(mes);
  const situacao = dados.previa ? "mês ainda não fechado (prévia)" : STATUS_FECHAMENTO[dados.fechamento.status].toLowerCase();
  const texto = [
    `📄 *${dados.clinica.nome}* — ${periodo}`,
    dados.atendimentos.length === 0 ? "Nenhum atendimento neste período." : `${dados.atendimentos.length} atendimento(s) · ${dados.projecoes} projeção(ões)`,
    `Total: ${moeda(p.total)}`,
    `Já pago: ${moeda(p.pago)} (${p.qtdPagos})`,
    `*Pendente: ${moeda(p.pendente)}*`,
    `Situação: ${situacao}`,
  ].join("\n");
  await canal.enviar(texto);

  if (dados.atendimentos.length === 0) return;
  if (!canal.enviarArquivo) return void (await canal.enviar("O PDF você baixa pelo sistema (tela de Fechamentos)."));
  try {
    const pdf = await gerarPdfFechamento(dados, { formas: lerFormas(null, dados.config), db });
    const ok = await canal.enviarArquivo(pdf, `${nomeArquivo(dados.clinica.nome, mes)}.pdf`, `Cobrança ${dados.clinica.nome} · ${nomeMes(mes)}`);
    if (!ok) await canal.enviar("Não consegui enviar o PDF agora. Baixe pelo sistema (tela de Fechamentos).");
  } catch (e) {
    console.error("[resumo clinica] pdf:", e instanceof Error ? e.message : e);
    await canal.enviar("Não consegui gerar o PDF agora. Baixe pelo sistema (tela de Fechamentos).");
  }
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
  if (txt(e.especie)) r.especie = primeiraMaiuscula(txt(e.especie)!);
  if (txt(e.raca)) r.raca = primeiraMaiuscula(txt(e.raca)!);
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

type RascunhoAtivo = { tipo: "atendimento"; dados: Rascunho } | { tipo: "despesa"; dados: RascunhoDespesa };

const SUFIXO_ULT_DESP = "#ult_desp";

async function salvarRascunho(db: SupabaseClient, chave: string, usuarioId: string, dados: Rascunho | RascunhoDespesa) {
  await db.from("whatsapp_rascunhos").upsert({ numero: chave, usuario_id: usuarioId, dados, criado_em: new Date().toISOString() });
}

async function lerRascunho(db: SupabaseClient, chave: string): Promise<RascunhoAtivo | null> {
  const { data } = await db.from("whatsapp_rascunhos").select("dados, criado_em").eq("numero", chave).maybeSingle();
  if (!data) return null;
  if (Date.now() - new Date(data.criado_em as string).getTime() > VALIDADE_RASCUNHO_MS) {
    await db.from("whatsapp_rascunhos").delete().eq("numero", chave);
    return null;
  }
  if (ehRascunhoDespesa(data.dados)) {
    return { tipo: "despesa", dados: { ...rascunhoDespesaVazio(), ...data.dados } };
  }
  return { tipo: "atendimento", dados: { ...rascunhoVazio(), ...(data.dados as Partial<Rascunho>) } };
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
async function lancar(db: SupabaseClient, r: Rascunho, canal: Canal): Promise<{ texto: string; id?: string }> {
  const valor = await calcularValorDoRascunho(db, r);
  if (valor === null) return { texto: "Não consegui calcular o valor. Confira clínica e projeções." };
  let valorLaudo = 0;
  if (r.laudista_id) {
    const { data: l } = await db.from("laudistas").select("valor_laudo").eq("id", r.laudista_id).single();
    valorLaudo = Number(l?.valor_laudo ?? 0);
  }
  const agora = new Date().toLocaleTimeString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const { data, error } = await db.from("atendimentos").insert({
    data: r.data ?? hojeISO(),
    hora: agora,
    clinica_id: r.clinica_id,
    animal_nome: r.animal,
    especie: r.especie,
    raca: r.raca,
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
    origem: canal.origem,
    criado_por: canal.usuarioId,
  }).select("id, numero").single();
  if (error) {
    console.error(`[${canal.origem}] erro ao lançar:`, error.message);
    return { texto: "Não consegui salvar o atendimento. Tente de novo ou lance pelo sistema." };
  }
  await db.from("whatsapp_rascunhos").delete().eq("numero", canal.chave);
  const salvo = data as { id: string; numero?: number | null };
  const sufixo = salvo.numero ? ` Nº ${salvo.numero}` : "";
  return { texto: `✅ Lançado${sufixo}: ${r.animal} · ${r.clinica_nome} · ${moeda(valor)}.\nPode mandar o próximo.`, id: salvo.id };
}

/**
 * Apaga um atendimento lançado por WhatsApp/Telegram: o último do usuário, ou o `id` do botão.
 * Só vale para o que o próprio usuário lançou pelo bot, em até 24 h e antes de entrar em fechamento.
 */
async function desfazer(db: SupabaseClient, usuarioId: string, id?: string): Promise<string> {
  let q = db
    .from("atendimentos")
    .select("id, numero, animal_nome, valor, fechamento_id, status_cobranca, criado_em, clinicas(nome)")
    .eq("criado_por", usuarioId)
    .in("origem", ["whatsapp", "telegram"]);
  q = id ? q.eq("id", id) : q.order("criado_em", { ascending: false }).limit(1);
  const { data } = await q;
  const a = (data ?? [])[0] as unknown as
    | { id: string; numero?: number | null; animal_nome: string; valor: number; fechamento_id: string | null; status_cobranca: string; criado_em: string; clinicas: { nome: string } | null }
    | undefined;
  if (!a) return id ? "Esse atendimento já foi desfeito (ou não existe mais)." : "Não encontrei nenhum atendimento lançado por aqui para desfazer.";
  if (Date.now() - new Date(a.criado_em).getTime() > LIMITE_DESFAZER_MS)
    return `Já passou de 24 h desde o lançamento de ${a.animal_nome}. Para apagar, use o sistema.`;
  if (a.fechamento_id || a.status_cobranca !== "aberto")
    return `${a.animal_nome} já entrou em um fechamento. Para alterar, use o sistema.`;
  const { error } = await db.from("atendimentos").delete().eq("id", a.id);
  if (error) {
    console.error("[desfazer] erro:", error.message);
    return "Não consegui desfazer agora. Tente pelo sistema.";
  }
  return `↩️ Desfeito${a.numero ? ` Nº ${a.numero}` : ""}: ${a.animal_nome} · ${a.clinicas?.nome ?? "—"} · ${moeda(Number(a.valor))}.`;
}

/** Grava a despesa (e as repetições mensais com o mesmo serie_id, se houver). */
async function lancarDespesa(db: SupabaseClient, r: RascunhoDespesa, canal: Canal): Promise<{ texto: string; desfazerDado?: string }> {
  if (!r.descricao || r.valor === null || !r.categoria) {
    return { texto: "Faltam dados obrigatórios da despesa. Confira descrição, valor e categoria." };
  }
  if (r.categoria_nova) {
    await db.from("categorias_despesa").insert({ nome: r.categoria }); // ignora se já existir
  }
  const dataBase = r.data ?? hojeISO();
  const repetir = Math.min(60, Math.max(0, Math.floor(r.repetir_meses || 0)));
  const serie_id = repetir > 0 ? crypto.randomUUID() : null;
  const linhas = Array.from({ length: repetir + 1 }, (_, i) => ({
    data: somarMeses(dataBase, i),
    categoria: r.categoria,
    descricao: r.descricao,
    valor: r.valor,
    observacoes: r.observacoes,
    serie_id,
    pago: i === 0 ? r.pago : false,
    criado_por: canal.usuarioId,
  }));

  const { data, error } = await db.from("despesas").insert(linhas).select("*");
  if (error) {
    console.error(`[${canal.origem}] erro ao lançar despesa:`, error.message);
    return { texto: "Não consegui salvar a despesa agora. Tente de novo ou lance pelo sistema." };
  }
  await db.from("whatsapp_rascunhos").delete().eq("numero", canal.chave);

  const salvas = (data as { id: string; numero?: number | null }[] | null) ?? [];
  const primeiroId = salvas[0]?.id;
  const primeiroNum = salvas[0]?.numero;
  const desfazerDado = serie_id ? `desf_s:${serie_id}` : primeiroId ? `desf_d:${primeiroId}` : undefined;
  if (primeiroId) {
    await db.from("whatsapp_rascunhos").upsert({
      numero: canal.chave + SUFIXO_ULT_DESP,
      usuario_id: canal.usuarioId,
      dados: { id: primeiroId, serie_id, criado_em: new Date().toISOString() },
      criado_em: new Date().toISOString(),
    });
  }

  const sufixoNum = primeiroNum ? ` Nº ${primeiroNum}` : "";
  const sufixoRep = repetir > 0 ? ` (${repetir + 1}x mensais)` : "";
  const sufixoSit = r.pago ? (repetir > 0 ? " · 1ª paga" : " · paga") : " · a pagar";
  return {
    texto: `✅ Despesa lançada${sufixoNum}: ${r.descricao} · ${r.categoria} · ${moeda(r.valor)}${sufixoRep}${sufixoSit}.\nPode mandar a próxima.`,
    desfazerDado,
  };
}

/** Apaga uma despesa (ou a série inteira criada junto) lançada pelo bot em até 24 h. */
async function desfazerDespesa(db: SupabaseClient, usuarioId: string, alvo: { id?: string; serieId?: string }): Promise<string> {
  if (alvo.serieId) {
    const { data } = await db
      .from("despesas")
      .select("id, descricao, valor, criado_em")
      .eq("serie_id", alvo.serieId)
      .eq("criado_por", usuarioId)
      .order("data");
    const lista = (data ?? []) as { id: string; descricao: string; valor: number; criado_em: string }[];
    if (lista.length === 0) return "Essa despesa já foi desfeita (ou não existe mais).";
    if (Date.now() - new Date(lista[0].criado_em).getTime() > LIMITE_DESFAZER_MS) {
      return `Já passou de 24 h desde o lançamento de ${lista[0].descricao}. Para apagar, use o sistema.`;
    }
    const { error } = await db.from("despesas").delete().eq("serie_id", alvo.serieId).eq("criado_por", usuarioId);
    if (error) {
      console.error("[desfazer despesa serie] erro:", error.message);
      return "Não consegui desfazer agora. Tente pelo sistema.";
    }
    return `↩️ Desfeita a série de ${lista.length} despesas: ${lista[0].descricao} · ${moeda(Number(lista[0].valor))}.`;
  }

  const { data } = await db
    .from("despesas")
    .select("id, descricao, valor, categoria, criado_em")
    .eq("id", alvo.id ?? "")
    .eq("criado_por", usuarioId)
    .maybeSingle();
  const d = data as { id: string; descricao: string; valor: number; categoria: string; criado_em: string } | null;
  if (!d) return "Essa despesa já foi desfeita (ou não existe mais).";
  if (Date.now() - new Date(d.criado_em).getTime() > LIMITE_DESFAZER_MS) {
    return `Já passou de 24 h desde o lançamento de ${d.descricao}. Para apagar, use o sistema.`;
  }
  const { error } = await db.from("despesas").delete().eq("id", d.id).eq("criado_por", usuarioId);
  if (error) {
    console.error("[desfazer despesa] erro:", error.message);
    return "Não consegui desfazer agora. Tente pelo sistema.";
  }
  return `↩️ Despesa desfeita: ${d.descricao} · ${d.categoria} · ${moeda(Number(d.valor))}.`;
}

/** Comando /desfazer sem botão: desfaz o lançamento mais recente feito pelo bot (atendimento ou despesa). */
async function desfazerUltimo(db: SupabaseClient, usuarioId: string, chave: string): Promise<string> {
  const [{ data: ultAtend }, { data: ultDesp }] = await Promise.all([
    db.from("atendimentos").select("id, criado_em").eq("criado_por", usuarioId).in("origem", ["whatsapp", "telegram"]).order("criado_em", { ascending: false }).limit(1),
    db.from("whatsapp_rascunhos").select("dados, criado_em").eq("numero", chave + SUFIXO_ULT_DESP).maybeSingle(),
  ]);
  const tAtend = ultAtend?.[0]?.criado_em ? new Date(ultAtend[0].criado_em as string).getTime() : 0;
  const tDesp = ultDesp?.criado_em ? new Date(ultDesp.criado_em as string).getTime() : 0;
  if (tDesp > tAtend && ultDesp) {
    const info = ultDesp.dados as { id?: string; serie_id?: string | null };
    const resp = await desfazerDespesa(db, usuarioId, info.serie_id ? { serieId: info.serie_id } : { id: info.id });
    await db.from("whatsapp_rascunhos").delete().eq("numero", chave + SUFIXO_ULT_DESP);
    return resp;
  }
  return desfazer(db, usuarioId);
}

/** Resumo financeiro de um período ("/resumo" de hoje ou "/mes" do mês atual). */
async function resumo(db: SupabaseClient, de: string, ate: string, rotulo: string): Promise<string> {
  type LinhaResumo = {
    data: string;
    valor: number;
    valor_laudo: number;
    laudo_status: string;
    status_cobranca: string;
    clinicas: { nome: string } | null;
  };
  const [lista, desp, { data: config }] = await Promise.all([
    buscarTudo<LinhaResumo>((a, b) =>
      db.from("atendimentos").select("data, valor, valor_laudo, laudo_status, status_cobranca, clinicas(nome)").gte("data", de).lte("data", ate).order("id").range(a, b) as never,
    ),
    totaisDespesas(db, de, ate),
    db.from("configuracoes").select("*").eq("id", 1).maybeSingle(),
  ]);

  if (lista.length === 0 && desp.total === 0) return `Nenhum atendimento nem despesa em ${rotulo}.`;

  const faturado = lista.reduce((s, a) => s + Number(a.valor), 0);
  const { recebido, aReceber } = separarRecebido(lista);
  const repasse = lista.reduce((s, a) => s + Number(a.valor_laudo ?? 0), 0);
  const imposto = config && lista.length > 0 ? (await estimarDoPeriodo(db, config as Config, de, ate, lista)).total : 0;
  const lucro = faturado - repasse - imposto - desp.total;
  const margem = percentual(lucro, faturado);
  const pendentes = lista.filter((a) => a.laudo_status === "pendente").length;

  const porClinica = new Map<string, { qtd: number; total: number }>();
  for (const a of lista) {
    const k = a.clinicas?.nome ?? "—";
    const g = porClinica.get(k) ?? { qtd: 0, total: 0 };
    g.qtd++; g.total += Number(a.valor);
    porClinica.set(k, g);
  }
  const linhasClinicas = [...porClinica.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 12)
    .map(([n, g]) => `• ${n}: ${g.qtd} (${moeda(g.total)})`);

  const linhas = [
    `📊 *Resumo — ${rotulo}*`,
    `Atendimentos: ${lista.length}${pendentes > 0 ? ` (${pendentes} laudo${pendentes === 1 ? "" : "s"} pendente${pendentes === 1 ? "" : "s"})` : ""}`,
    `Faturado: ${moeda(faturado)}${faturado > 0 ? ` (recebido: ${moeda(recebido)} · a receber: ${moeda(aReceber)})` : ""}`,
    `Repasse laudistas: ${moeda(repasse)}`,
    `Imposto estimado: ${moeda(imposto)}`,
    `Despesas: ${moeda(desp.total)}${desp.total > 0 ? ` (pagas: ${moeda(desp.pagas)} · a pagar: ${moeda(desp.total - desp.pagas)})` : ""}`,
    `*Lucro previsto: ${moeda(lucro)}${margem !== "—" ? ` (${margem})` : ""}*`,
  ];
  if (linhasClinicas.length) linhas.push("", "*Por clínica:*", ...linhasClinicas);
  return linhas.join("\n");
}

/** Resumo detalhado das despesas de um mês ("/despesas", "despesas mês passado", "despesas de outubro"). */
async function resumoDespesas(db: SupabaseClient, mes: string): Promise<string> {
  const { inicio, fim } = intervaloMes(mes);
  const [anoAtual, mesAtual] = mes.split("-").map(Number);
  const dtAnt = new Date(Date.UTC(anoAtual, mesAtual - 2, 1));
  const mesAnt = `${dtAnt.getUTCFullYear()}-${String(dtAnt.getUTCMonth() + 1).padStart(2, "0")}`;
  const ant = intervaloMes(mesAnt);

  const [lista, despAnt] = await Promise.all([
    buscarTudo<Despesa>((a, b) =>
      db.from("despesas").select("*").gte("data", inicio).lte("data", fim).order("data").order("id").range(a, b) as never,
    ),
    totaisDespesas(db, ant.inicio, ant.fim),
  ]);

  if (lista.length === 0) return `💸 Nenhuma despesa lançada em *${nomeMes(mes)}*.`;

  const total = lista.reduce((s, d) => s + Number(d.valor), 0);
  const pagasLista = lista.filter((d) => d.pago);
  const pagas = pagasLista.reduce((s, d) => s + Number(d.valor), 0);
  const aPagar = total - pagas;
  const qtdAPagar = lista.length - pagasLista.length;

  const porCat = new Map<string, number>();
  for (const d of lista) porCat.set(d.categoria, (porCat.get(d.categoria) ?? 0) + Number(d.valor));
  const cats = [...porCat.entries()].sort((a, b) => b[1] - a[1]);

  const linhas = [
    `💸 *Despesas — ${nomeMes(mes)}*`,
    `Total: *${moeda(total)}* (${lista.length} despesa${lista.length === 1 ? "" : "s"})`,
    `Pagas: ${moeda(pagas)} (${pagasLista.length}) · A pagar: ${moeda(aPagar)} (${qtdAPagar})`,
  ];
  if (despAnt.total > 0) {
    const cmp = comparar(total, despAnt.total);
    if (cmp.diferenca === 0) linhas.push("Comparação: igual ao mês anterior");
    else linhas.push(`Comparação: ${cmp.diferenca > 0 ? "▲" : "▼"} ${cmp.percentual !== null ? `${Math.abs(cmp.percentual)}%` : moeda(Math.abs(cmp.diferenca))} vs ${nomeMes(mesAnt)}`);
  }
  linhas.push("", "*Por categoria:*", ...cats.map(([cat, v]) => `• ${iconeCategoria(cat)} ${cat}: ${moeda(v)} (${percentual(v, total)})`));
  return linhas.join("\n");
}

const COBRANCA_CURTA: Record<string, string> = {
  aberto: "🟡 Em aberto",
  fechado: "🔵 Fechado",
  nf_emitida: "🟣 NF emitida",
  pago: "💰 Pago",
};

const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Lista os X últimos atendimentos (compacto para ler bem no celular, com status de laudo e cobrança). */
async function ultimosAtendimentos(db: SupabaseClient, qtd: number, limitado: boolean): Promise<string> {
  type Item = {
    numero?: number | null;
    data: string;
    animal_nome: string;
    valor: number;
    laudo_status: string;
    status_cobranca: string;
    clinicas: { nome: string } | null;
  };
  const { data, error } = await db
    .from("atendimentos")
    .select("numero, data, animal_nome, valor, laudo_status, status_cobranca, clinicas(nome)")
    .order("data", { ascending: false })
    .order("hora", { ascending: false, nullsFirst: false })
    .order("criado_em", { ascending: false })
    .limit(qtd);
  if (error) {
    console.error("[ultimos atendimentos] erro:", error.message);
    return "Não consegui buscar os últimos atendimentos agora. Tente de novo em instantes.";
  }
  const lista = (data ?? []) as unknown as Item[];
  if (lista.length === 0) return "📋 Nenhum atendimento lançado ainda.";

  const cab = `📋 *Últimos ${lista.length} atendimento${lista.length === 1 ? "" : "s"}*${limitado ? " (máx. 30)" : ""}:`;
  const blocos = lista.map((a) => {
    const num = a.numero ? `*Nº ${a.numero}* · ` : "";
    const laudo = a.laudo_status === "enviado" ? "✅ Enviado" : "⏳ Pendente";
    const cobr = COBRANCA_CURTA[a.status_cobranca] ?? a.status_cobranca;
    return `${num}${dataCurta(a.data)} · *${a.animal_nome}* (${a.clinicas?.nome ?? "—"})\n${moeda(Number(a.valor))} · Laudo: ${laudo} · ${cobr}`;
  });
  return [
    cab,
    "",
    ...blocos.flatMap((b, i) => (i === 0 ? [b] : ["", b])),
    "",
    '_Dica: "enviei o laudo do atendimento 15" ou "atendimento 15 pago em Pix hoje"._',
  ].join("\n");
}

/** Lista as X últimas despesas até a data de hoje (ignora parcelas futuras; sem categoria para ficar limpo). */
async function ultimasDespesas(db: SupabaseClient, hoje: string, qtd: number, limitado: boolean): Promise<string> {
  type Item = { numero?: number | null; data: string; descricao: string; valor: number; pago: boolean };
  const { data, error } = await db
    .from("despesas")
    .select("*")
    .lte("data", hoje)
    .order("data", { ascending: false })
    .order("criado_em", { ascending: false })
    .order("id", { ascending: false })
    .limit(qtd);
  if (error) {
    console.error("[ultimas despesas] erro:", error.message);
    return "Não consegui buscar as últimas despesas agora. Tente de novo em instantes.";
  }
  const lista = (data ?? []) as unknown as Item[];
  if (lista.length === 0) return "💸 Nenhuma despesa lançada até hoje.";

  const temNumero = lista.some((d) => d.numero != null);
  const cab = `💸 *Últimas ${lista.length} despesa${lista.length === 1 ? "" : "s"}* (até hoje${limitado ? " · máx. 30" : ""}):`;
  const blocos = lista.map((d) => {
    const num = d.numero != null ? `*Nº ${d.numero}* · ` : "";
    const sit = d.pago ? "✅ Paga" : "⏳ A pagar";
    return `${num}${dataCurta(d.data)} · ${d.descricao}\n${moeda(Number(d.valor))} · ${sit}`;
  });
  const dica = temNumero
    ? '_Dica: para pagar, mande "despesa 5 paga" ou "marcar como paga a despesa 5"._'
    : "_Para marcar despesas como pagas pelo número, rode a migração 018_despesas_numero.sql no Supabase._";
  return [cab, "", ...blocos.flatMap((b, i) => (i === 0 ? [b] : ["", b])), "", dica].join("\n");
}

/** Marca despesas como pagas (ou volta para a pagar) pelo número sequencial (migração 018). */
async function marcarDespesasPagas(db: SupabaseClient, numeros: number[], pago: boolean): Promise<{ texto: string; voltar?: Botao[][] }> {
  const { data, error } = await db
    .from("despesas")
    .select("id, numero, data, descricao, valor, pago")
    .in("numero", numeros);
  if (error) {
    if (/numero/i.test(error.message)) {
      return { texto: "Para marcar despesas pelo número no Telegram, rode a migração `018_despesas_numero.sql` no SQL Editor do Supabase." };
    }
    console.error("[pagar despesa] erro:", error.message);
    return { texto: "Não consegui consultar as despesas agora. Tente de novo ou use o sistema." };
  }
  type Item = { id: string; numero: number; data: string; descricao: string; valor: number; pago: boolean };
  const achadas = (data ?? []) as unknown as Item[];
  const desc = (d: Item) => `• Nº ${d.numero} · ${dataCurta(d.data)} · ${d.descricao} · ${moeda(Number(d.valor))}`;

  const mudar = achadas.filter((d) => Boolean(d.pago) !== pago);
  const jaEstavam = achadas.filter((d) => Boolean(d.pago) === pago);
  const naoAchei = numeros.filter((n) => !achadas.some((d) => d.numero === n));

  if (mudar.length > 0) {
    const { error: erroUp } = await db.from("despesas").update({ pago }).in("id", mudar.map((d) => d.id));
    if (erroUp) {
      console.error("[pagar despesa] erro ao atualizar:", erroUp.message);
      return { texto: "Não consegui atualizar a despesa agora. Tente de novo ou use o sistema." };
    }
  }

  const linhas: string[] = [];
  if (mudar.length) {
    linhas.push(
      pago
        ? `✅ *Despesa${mudar.length === 1 ? "" : "s"} marcada${mudar.length === 1 ? "" : "s"} como paga${mudar.length === 1 ? "" : "s"}:*`
        : `↩️ *Despesa${mudar.length === 1 ? "" : "s"} voltou para a pagar:*`,
      ...mudar.map(desc),
    );
    if (mudar.length > 1) linhas.push(`Total: ${moeda(mudar.reduce((s, d) => s + Number(d.valor), 0))}`);
  }
  if (jaEstavam.length) {
    linhas.push(`Já estava como ${pago ? "paga" : "a pagar"}: ${jaEstavam.map((d) => `Nº ${d.numero}`).join(", ")}.`);
  }
  if (naoAchei.length) {
    linhas.push(`⚠️ Não encontrei a despesa ${naoAchei.map((n) => `Nº ${n}`).join(", ")}. Confira o número na tela de Despesas ou em "últimas despesas".`);
  }

  const voltar: Botao[][] | undefined = mudar.length === 1
    ? [[{ texto: pago ? "↩️ Voltar para a pagar" : "✅ Marcar como paga", dado: `despesa ${mudar[0].numero} ${pago ? "a pagar" : "paga"}` }]]
    : undefined;
  return { texto: linhas.join("\n"), voltar };
}
