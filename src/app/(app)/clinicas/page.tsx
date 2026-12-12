import Link from "next/link";
import { ModalBotao } from "@/components/modal";
import { LinhaClicavel } from "@/components/linha-clicavel";
import { FormClinica } from "./form-clinica";
import { brl } from "@/lib/precos";
import { carregarConfig, exigirUsuario, type Clinica } from "@/lib/dados";

export default async function Clinicas() {
  const { supabase } = await exigirUsuario();
  const [config, { data }] = await Promise.all([
    carregarConfig(),
    supabase.from("clinicas").select("*").order("ativo", { ascending: false }).order("nome"),
  ]);
  const clinicas = (data ?? []) as Clinica[];
  const especial = (c: Clinica) =>
    [c.preco_1, c.preco_2, c.preco_3, c.preco_extra, c.preco_ecg].some((v) => v !== null && v !== undefined);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-marinho">Clínicas</h1>
        <ModalBotao rotulo="+ Nova clínica" titulo="Nova clínica">
          <FormClinica config={config} modal />
        </ModalBotao>
      </div>
      <p className="text-sm text-slate-500">
        Tabela padrão: 1 proj. {brl(config.preco_1)} · 2 proj. {brl(config.preco_2)} · 3 proj. {brl(config.preco_3)} ·
        extra {brl(config.preco_extra)} · ECG {brl(config.preco_ecg)}
      </p>
      <div className="card overflow-x-auto p-0">
        <table className="tabela">
          <thead><tr><th>Nome</th><th>Contato</th><th>Tabela</th><th>Status</th></tr></thead>
          <tbody>
            {clinicas.map((c) => (
              <LinhaClicavel key={c.id} href={`/clinicas/${c.id}`} className={`hover:bg-slate-50 ${c.ativo ? "" : "opacity-50"}`}>
                <td>
                  <Link href={`/clinicas/${c.id}`} className="font-semibold text-marinho hover:underline">{c.nome}</Link>
                  {c.tipo === "domiciliar" && <span className="selo ml-2 bg-sky-100 text-sky-800">Domiciliar</span>}
                </td>
                <td className="text-slate-500">{[c.responsavel, c.telefone].filter(Boolean).join(" · ") || "—"}</td>
                <td>{especial(c) ? <span className="selo bg-turquesa/15 text-marinho">Especial</span> : <span className="text-slate-400">Padrão</span>}</td>
                <td>{c.ativo ? "Ativa" : "Inativa"}</td>
              </LinhaClicavel>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
