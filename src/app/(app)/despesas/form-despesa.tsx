import { FormAcao } from "@/components/form-acao";
import type { Despesa } from "@/lib/despesas";
import { salvarDespesa } from "./acoes";
import { CamposDespesa } from "./campos-despesa";

export function FormDespesa({ despesa: d, hoje, extras }: { despesa?: Despesa; hoje: string; extras: string[] }) {
  return (
    <FormAcao acao={salvarDespesa} botao={d ? "Salvar" : "Lançar despesa"} className="grid gap-3 sm:grid-cols-2">
      <CamposDespesa despesa={d} hoje={hoje} extras={extras} />
    </FormAcao>
  );
}
