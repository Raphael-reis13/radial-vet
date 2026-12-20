"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { SeletorData } from "@/components/calendario";
import { SeletorHora } from "@/components/seletor-hora";
import { useEffect } from "react";
import { salvarAtendimento, type EstadoForm } from "./acoes";
import { GRUPOS_REGIAO, REGIOES_PADRAO } from "@/lib/regioes";
import { CamposLaudista } from "../laudistas/campos-laudista";
import { brl, calcularValor, tabelaDaClinica, type TabelaParcial, type TipoExame } from "@/lib/precos";
import type { Atendimento, Clinica, Config, Laudista } from "@/lib/dados";
import { Modal } from "@/components/modal";
import { FormAcao } from "@/components/form-acao";
import { salvarLaudista } from "../cadastros-acoes";
import { CamposPagamento, ListaContas } from "./pagamento";

const ESPECIES = ["Cão", "Gato", "Ave", "Roedor", "Réptil", "Outro"];
const OUTRA = "__outra__";

/** Asterisco: vermelho enquanto o campo está vazio, cinza quando preenchido. */
function Ast({ ok }: { ok: boolean }) {
  return <span className={ok ? "text-slate-400" : "text-red-500"}> *</span>;
}
const NOVO_LAUDISTA = "__novo__";

export function FormularioAtendimento({
  clinicas, laudistas, config, atendimento, hoje, regioesExtras = [], contas = [], emModal = false, aoSalvar, aoCancelar,
}: {
  clinicas: Clinica[];
  laudistas: Laudista[];
  config: Config;
  atendimento?: Atendimento;
  hoje: string;
  regioesExtras?: string[];
  /** Contas já usadas em pagamentos (sugestões). */
  contas?: string[];
  /** Dentro de uma janela: não troca de tela ao salvar; avisa quem abriu. */
  emModal?: boolean;
  aoSalvar?: (continuar: boolean) => void;
  aoCancelar?: () => void;
}) {
  const [estado, acao, salvando] = useActionState<EstadoForm, FormData>(
    async (anterior, f) => ({ ...(await salvarAtendimento(anterior, f)), vez: Date.now() }),
    {},
  );
  useEffect(() => {
    if (estado.ok) aoSalvar?.(!!estado.continuar);
    // só reage a um novo resultado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.vez]);
  const a = atendimento;

  const [clinicaId, setClinicaId] = useState(a?.clinica_id ?? "");
  const [tipo, setTipo] = useState<TipoExame>(a?.tipo_exame ?? "raio_x");
  const [projecoes, setProjecoes] = useState(a?.projecoes ?? 2);
  const [plantao, setPlantao] = useState(a?.plantao ?? false);
  const [ajustado, setAjustado] = useState(a?.valor_ajustado ?? false);
  const [laudistaId, setLaudistaId] = useState(a?.laudista_id ?? "");
  const [laudoAjustado, setLaudoAjustado] = useState(false);
  const [laudoStatus, setLaudoStatus] = useState(a?.laudo_status ?? "pendente");
  const [modalLaudista, setModalLaudista] = useState(false);
  const [cobranca, setCobranca] = useState<string>(a?.status_cobranca ?? "aberto");

  const regiaoInicial = a?.regiao ?? "";
  const regiaoPadrao = [...REGIOES_PADRAO, ...regioesExtras].includes(regiaoInicial);
  const [regiaoSel, setRegiaoSel] = useState(regiaoInicial === "" ? "" : regiaoPadrao ? regiaoInicial : OUTRA);
  const [regiaoOutra, setRegiaoOutra] = useState(regiaoInicial && !regiaoPadrao ? regiaoInicial : "");
  const regiaoValor = regiaoSel === OUTRA ? regiaoOutra : regiaoSel;

  // Idade: número + unidade (guardada como texto, ex.: "8 anos")
  const idadeLida = /^(\d+)\s*(ano|anos|mes|mês|meses|dia|dias)\b/i.exec(a?.idade ?? "");
  const idadeUnidade = idadeLida ? (/^m/i.test(idadeLida[2]) ? "meses" : /^d/i.test(idadeLida[2]) ? "dias" : "anos") : "anos";

  // Campos de texto livres: acompanha se estão preenchidos (para o asterisco)
  const [txt, setTxt] = useState<Record<string, boolean>>({
    animal_nome: !!a?.animal_nome, especie: !!a?.especie, raca: !!a?.raca, idade_num: !!idadeLida?.[1],
  });
  const marca = (e: React.FormEvent<HTMLFormElement>) => {
    const el = e.target as HTMLInputElement;
    if (el.name && el.name in txt) setTxt((p) => ({ ...p, [el.name]: el.value.trim() !== "" }));
  };

  const clinica = clinicas.find((c) => c.id === clinicaId);
  const laudista = laudistas.find((l) => l.id === laudistaId);

  const valorTabela = useMemo(
    () =>
      a && !a.valor_ajustado && a.clinica_id === clinicaId && a.tipo_exame === tipo &&
      (tipo === "ecg" || a.projecoes === projecoes) && a.plantao === plantao
        ? Number(a.valor) // valor já gravado (não muda se a tabela mudar depois)
        : calcularValor({
        tipo, projecoes, plantao,
        tabela: tabelaDaClinica(config as TabelaParcial, clinica),
        multiplicadorPlantao: Number(config.multiplicador_plantao),
      }),
    [a, clinicaId, tipo, projecoes, plantao, clinica, config],
  );
  const temTabelaEspecial = clinica && ["preco_1", "preco_2", "preco_3", "preco_extra", "preco_ecg"].some(
    (k) => clinica[k as keyof TabelaParcial] != null && clinica[k as keyof TabelaParcial] !== "",
  );

  return (
    <>
    <form action={acao} onInput={marca} className="space-y-4">
      <ListaContas contas={contas} />
      {a && <input type="hidden" name="id" value={a.id} />}
      {emModal && <input type="hidden" name="modal" value="1" />}

      <section className="card grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <label className="rotulo">Clínica<Ast ok={!!clinicaId} /></label>
          <select name="clinica_id" required className="campo" value={clinicaId} onChange={(e) => setClinicaId(e.target.value)}>
            <option value="">Selecione...</option>
            {clinicas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          {temTabelaEspecial && <p className="mt-1 text-xs text-turquesa">Esta clínica tem tabela de preço especial.</p>}
        </div>
        <div>
          <label className="rotulo">Data<Ast ok /></label>
          <SeletorData nome="data" obrigatorio valor={a?.data ?? hoje} />
        </div>
        <div>
          <label className="rotulo">Horário</label>
          <SeletorHora nome="hora" valor={a?.hora?.slice(0, 5) ?? ""} />
        </div>
        <div>
          <label className="rotulo">Veterinário solicitante</label>
          <input name="veterinario_solicitante" className="campo" defaultValue={a?.veterinario_solicitante ?? ""} />
        </div>
      </section>

      <section className="card grid gap-4 sm:grid-cols-3">
        <h2 className="text-sm font-bold text-marinho sm:col-span-3">Animal e tutor</h2>
        <div>
          <label className="rotulo">Nome do animal<Ast ok={txt.animal_nome} /></label>
          <input name="animal_nome" required className="campo" defaultValue={a?.animal_nome ?? ""} />
        </div>
        <div>
          <label className="rotulo">Espécie<Ast ok={txt.especie} /></label>
          <input name="especie" list="especies" required className="campo" defaultValue={a?.especie ?? ""} />
          <datalist id="especies">{ESPECIES.map((e) => <option key={e} value={e} />)}</datalist>
        </div>
        <div>
          <label className="rotulo">Raça<Ast ok={txt.raca} /></label>
          <input name="raca" required className="campo" defaultValue={a?.raca ?? ""} />
        </div>
        <div>
          <label className="rotulo">Idade<Ast ok={txt.idade_num} /></label>
          <div className="flex gap-2">
            <input name="idade_num" required type="number" inputMode="numeric" min={0} max={999} step={1} className="campo" placeholder="ex.: 8"
              defaultValue={idadeLida?.[1] ?? ""} />
            <select name="idade_unid" className="campo w-28 shrink-0" defaultValue={idadeUnidade}>
              <option value="anos">anos</option>
              <option value="meses">meses</option>
              <option value="dias">dias</option>
            </select>
          </div>
        </div>
        <div>
          <label className="rotulo">Peso (kg)</label>
          <input name="peso_kg" type="number" inputMode="decimal" step="0.001" min={0} max={999} className="campo" placeholder="ex.: 9.400" defaultValue={a?.peso_kg ?? ""} />
        </div>
        <div>
          <label className="rotulo">Tutor</label>
          <input name="tutor_nome" className="campo" placeholder="Não informado" defaultValue={a?.tutor_nome ?? ""} />
        </div>
        <div>
          <label className="rotulo">Telefone do tutor</label>
          <input name="tutor_telefone" type="tel" className="campo" defaultValue={a?.tutor_telefone ?? ""} />
        </div>
      </section>

      <section className="card grid gap-4 sm:grid-cols-3">
        <h2 className="text-sm font-bold text-marinho sm:col-span-3">Exame</h2>
        <div>
          <label className="rotulo">Tipo<Ast ok /></label>
          <div className="flex gap-2">
            {(["raio_x", "ecg"] as const).map((t) => (
              <label key={t} className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-semibold ${tipo === t ? "border-turquesa bg-turquesa/10 text-marinho" : "border-slate-300 text-slate-500"}`}>
                <input type="radio" name="tipo_exame" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="sr-only" />
                {t === "raio_x" ? "Raio-X" : "ECG"}
              </label>
            ))}
          </div>
        </div>
        {tipo === "raio_x" && (
          <>
            <div>
              <label className="rotulo">Projeções<Ast ok={projecoes >= 1} /></label>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secundario px-3" onClick={() => setProjecoes(Math.max(1, projecoes - 1))}>−</button>
                <input name="projecoes" type="number" min={1} className="campo text-center" value={projecoes}
                  onChange={(e) => setProjecoes(Number(e.target.value))} />
                <button type="button" className="btn-secundario px-3" onClick={() => setProjecoes(projecoes + 1)}>+</button>
              </div>
            </div>
            <div>
              <label className="rotulo">Região<Ast ok={regiaoValor.trim() !== ""} /></label>
              <select required className="campo" value={regiaoSel} onChange={(e) => setRegiaoSel(e.target.value)}>
                <option value="">Selecione...</option>
                {regioesExtras.length > 0 && (
                  <optgroup label="Suas regiões">
                    {regioesExtras.map((r) => <option key={r} value={r}>{r}</option>)}
                  </optgroup>
                )}
                {GRUPOS_REGIAO.map((g) => (
                  <optgroup key={g.grupo} label={g.grupo}>
                    {g.itens.map((r) => <option key={r} value={r}>{r}</option>)}
                  </optgroup>
                ))}
                <option value={OUTRA}>Outra (digitar)…</option>
              </select>
              {regiaoSel === OUTRA && (
                <input className="campo mt-2" maxLength={60} placeholder="Digite a região (ex.: Esôfago contrastado)" value={regiaoOutra}
                  onChange={(e) => setRegiaoOutra(e.target.value)} required />
              )}
              <input type="hidden" name="regiao" value={regiaoValor} />
            </div>
          </>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-3">
          <input type="checkbox" name="plantao" checked={plantao} onChange={(e) => setPlantao(e.target.checked)} className="h-5 w-5 accent-turquesa" />
          Plantão (valor em dobro)
        </label>

        <div className="rounded-lg bg-marinho p-4 text-white sm:col-span-3">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-wide text-white/60">Valor pela tabela</div>
              <div className={`text-2xl font-bold ${ajustado ? "text-white/40 line-through" : "text-turquesa-claro"}`}>{brl(valorTabela)}</div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="valor_ajustado" checked={ajustado} onChange={(e) => setAjustado(e.target.checked)} className="h-4 w-4 accent-turquesa" />
              Ajustar valor
            </label>
          </div>
          {ajustado && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input name="valor" type="number" step="0.01" min={0} required className="campo text-slate-900" placeholder="Valor (R$)"
                defaultValue={a?.valor_ajustado ? a.valor : valorTabela} />
              <input name="motivo_ajuste" className="campo text-slate-900" placeholder="Motivo do ajuste" defaultValue={a?.motivo_ajuste ?? ""} />
            </div>
          )}
        </div>
      </section>

      <section className="card grid gap-4 sm:grid-cols-3">
        <h2 className="text-sm font-bold text-marinho sm:col-span-3">Laudo</h2>
        <div>
          <label className="rotulo">Laudista<Ast ok={!!laudistaId} /></label>
          <select name="laudista_id" required className="campo" value={laudistaId}
            onChange={(e) => (e.target.value === NOVO_LAUDISTA ? setModalLaudista(true) : setLaudistaId(e.target.value))}>
            <option value="">Selecione...</option>
            {laudistas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            <option value={NOVO_LAUDISTA}>➕ Cadastrar novo laudista…</option>
          </select>
          {laudista && (
            <div className="mt-1 text-xs text-slate-500">
              Repasse: {laudoAjustado ? "valor ajustado" : brl(a?.laudista_id === laudista.id ? a.valor_laudo : laudista.valor_laudo)}
              <label className="ml-2 inline-flex items-center gap-1">
                <input type="checkbox" name="valor_laudo_ajustado" checked={laudoAjustado} onChange={(e) => setLaudoAjustado(e.target.checked)} />
                ajustar
              </label>
            </div>
          )}
          {laudista && laudoAjustado && (
            <input name="valor_laudo" type="number" step="0.01" min={0} className="campo mt-2" placeholder="Repasse (R$)"
              defaultValue={laudista.valor_laudo} />
          )}
        </div>
        <div>
          <label className="rotulo">Status do laudo</label>
          <select name="laudo_status" className="campo" value={laudoStatus} onChange={(e) => setLaudoStatus(e.target.value as "pendente" | "enviado")}>
            <option value="pendente">Pendente</option>
            <option value="enviado">Enviado</option>
          </select>
        </div>
        {laudoStatus === "enviado" && (
          <div>
            <label className="rotulo">Data do laudo</label>
            <SeletorData nome="laudo_data" valor={a?.laudo_data ?? hoje} />
          </div>
        )}
      </section>

      <section className="card grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="rotulo">Observações</label>
          <textarea name="observacoes" rows={2} className="campo" defaultValue={a?.observacoes ?? ""} />
        </div>
        <div>
          <label className="rotulo">Cobrança</label>
          <select name="status_cobranca" className="campo" value={cobranca} onChange={(e) => setCobranca(e.target.value)} disabled={!!a?.fechamento_id}>
            <option value="aberto">Em aberto</option>
            <option value="fechado">Fechado</option>
            <option value="nf_emitida">NF emitida</option>
            <option value="pago">Pago</option>
          </select>
          {a?.fechamento_id && <p className="mt-1 text-xs text-slate-400">Controlada pelo fechamento do mês. O pagamento deste atendimento se registra pelo botão &quot;Pagamento&quot; no alto da página.</p>}
        </div>
      </section>

      {cobranca === "pago" && !a?.fechamento_id && (
        <section className="card grid gap-4 sm:grid-cols-2">
          <h2 className="text-sm font-bold text-marinho sm:col-span-2">Pagamento</h2>
          <CamposPagamento hoje={hoje} obrigatorio={a?.status_cobranca !== "pago"}
            inicial={{ forma_pagamento: a?.forma_pagamento, conta_recebimento: a?.conta_recebimento, obs_pagamento: a?.obs_pagamento, data_pagamento: a?.data_pagamento }} />
        </section>
      )}

      {estado.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{estado.erro}</p>}

      <div className="flex flex-wrap gap-2">
        <button className="btn-primario flex-1 sm:flex-none" disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</button>
        {!a && (
          <button name="continuar" value="1" className="btn-secundario flex-1 sm:flex-none" disabled={salvando}>
            Salvar e lançar outro
          </button>
        )}
        {emModal ? (
          <button type="button" className="btn-secundario flex-1 sm:flex-none" onClick={aoCancelar}>Cancelar</button>
        ) : (
          <Link href="/atendimentos" className="btn-secundario flex-1 sm:flex-none">Cancelar</Link>
        )}
      </div>
    </form>

    <Modal aberto={modalLaudista} onFechar={() => setModalLaudista(false)} titulo="Novo laudista" estreito fecharFora={false}>
      <FormAcao acao={salvarLaudista} botao="Cadastrar" aoSalvar={(e) => e.id && setLaudistaId(e.id)} className="grid gap-3 sm:grid-cols-2">
        <CamposLaudista valorPadrao={config.valor_laudo_padrao} />
      </FormAcao>
    </Modal>
    </>
  );
}
