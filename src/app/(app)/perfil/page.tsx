import { exigirUsuario } from "@/lib/dados";
import { PerfilConteudo } from "./conteudo";

export default async function Perfil() {
  const { user, perfil } = await exigirUsuario();
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold text-marinho">Meu perfil</h1>
      <PerfilConteudo user={user} perfil={perfil} />
    </div>
  );
}
