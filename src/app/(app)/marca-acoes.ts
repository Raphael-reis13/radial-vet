"use server";

import { revalidatePath } from "next/cache";
import { exigirUsuario } from "@/lib/dados";
import { dimensoesImagem } from "@/lib/imagem";

export type EstadoLogo = { erro?: string; ok?: string };

// O limite padrão de envio das Server Actions é 1 MB; a logo em base64 ocupa ~33% a mais.
const MAX_BYTES = 700 * 1024;

export async function salvarLogo(_: EstadoLogo, f: FormData): Promise<EstadoLogo> {
  const { supabase, perfil } = await exigirUsuario();
  if (perfil?.papel !== "admin") return { erro: "Só o administrador pode trocar a logo." };
  const arquivo = f.get("logo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha um arquivo de imagem." };
  if (arquivo.size > MAX_BYTES) return { erro: "A imagem passa de 700 KB. Use uma versão menor (PNG ou JPG)." };
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  const dim = dimensoesImagem(bytes);
  if (!dim) return { erro: "Formato não aceito. Envie PNG ou JPG." };
  const { error } = await supabase.from("empresa_logo").upsert({
    id: 1,
    tipo: dim.tipo,
    dados: bytes.toString("base64"),
    atualizado_em: new Date().toISOString(),
  });
  if (error) return { erro: /empresa_logo/i.test(error.message) ? "Rode a migração 009 no Supabase antes. " + error.message : error.message };
  revalidatePath("/", "layout");
  return { ok: "Logo salva." };
}

export async function removerLogo(): Promise<void> {
  const { supabase, perfil } = await exigirUsuario();
  if (perfil?.papel !== "admin") return;
  await supabase.from("empresa_logo").delete().eq("id", 1);
  revalidatePath("/", "layout");
}
