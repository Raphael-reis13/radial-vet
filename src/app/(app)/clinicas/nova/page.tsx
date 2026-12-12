import { carregarConfig, exigirUsuario } from "@/lib/dados";
import { FormClinica } from "../form-clinica";

export default async function NovaClinica() {
  await exigirUsuario();
  const config = await carregarConfig();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-marinho">Nova clínica</h1>
      <FormClinica config={config} />
    </div>
  );
}
