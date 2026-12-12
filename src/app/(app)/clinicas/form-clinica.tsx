import { brl } from "@/lib/precos";
import type { Clinica, Config } from "@/lib/dados";
import { FormAcao } from "@/components/form-acao";
import { salvarClinica } from "../cadastros-acoes";

export function FormClinica({ clinica: c, config, modal = false }: { clinica?: Clinica; config: Config; modal?: boolean }) {
  const precos = [
    ["preco_1", "1 projeção"],
    ["preco_2", "2 projeções"],
    ["preco_3", "3 projeções"],
    ["preco_extra", "Projeção extra (4ª+)"],
    ["preco_ecg", "ECG"],
  ] as const;

  return (
    <FormAcao acao={salvarClinica} className="space-y-4">
      {c && <input type="hidden" name="id" value={c.id} />}
      {modal && <input type="hidden" name="modal" value="1" />}
      <section className="card grid gap-4 sm:grid-cols-2">
        <div>
          <label className="rotulo">Nome *</label>
          <input name="nome" required className="campo" defaultValue={c?.nome ?? ""} />
        </div>
        <div>
          <label className="rotulo">Tipo</label>
          <select name="tipo" className="campo" defaultValue={c?.tipo ?? "clinica"}>
            <option value="clinica">Clínica</option>
            <option value="domiciliar">Domiciliar</option>
          </select>
        </div>
        <div><label className="rotulo">CNPJ</label><input name="cnpj" className="campo" defaultValue={c?.cnpj ?? ""} /></div>
        <div><label className="rotulo">Responsável</label><input name="responsavel" className="campo" defaultValue={c?.responsavel ?? ""} /></div>
        <div><label className="rotulo">Telefone / WhatsApp</label><input name="telefone" type="tel" className="campo" defaultValue={c?.telefone ?? ""} /></div>
        <div><label className="rotulo">E-mail (para cobrança)</label><input name="email" type="email" className="campo" defaultValue={c?.email ?? ""} /></div>
        <div className="sm:col-span-2">
          <label className="rotulo">Como esta clínica paga</label>
          <input name="condicao_pagamento" className="campo" placeholder="Ex.: Boleto no fim do mês · Pix a cada exame · Fecha dia 25" defaultValue={c?.condicao_pagamento ?? ""} />
        </div>
        <div className="sm:col-span-2"><label className="rotulo">Endereço</label><input name="endereco" className="campo" defaultValue={c?.endereco ?? ""} /></div>
        <div className="sm:col-span-2"><label className="rotulo">Observações</label><textarea name="observacoes" rows={2} className="campo" defaultValue={c?.observacoes ?? ""} /></div>
        {c && (
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="ativo" defaultChecked={c.ativo} className="h-4 w-4 accent-turquesa" /> Clínica ativa
          </label>
        )}
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="font-bold text-marinho">Tabela de preço especial</h2>
          <p className="text-sm text-slate-500">Deixe em branco para usar a tabela padrão. Plantão continua sendo o dobro do valor.</p>
        </div>
        <div className="grid items-end gap-3 sm:grid-cols-5">
          {precos.map(([k, rotulo]) => (
            <div key={k}>
              <label className="rotulo">{rotulo}</label>
              <input name={k} type="number" step="0.01" min={0} className="campo"
                placeholder={brl(config[k])} defaultValue={c?.[k] ?? ""} />
            </div>
          ))}
        </div>
      </section>
    </FormAcao>
  );
}
