import { exigirUsuario } from "@/lib/dados";
import { carregarLogo } from "@/lib/marca";

/** Entrega a logo da empresa só para quem está logado (ela não fica em arquivo público). */
export async function GET() {
  await exigirUsuario();
  const logo = await carregarLogo();
  if (!logo) return new Response("Sem logo", { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.tipo === "png" ? "image/png" : "image/jpeg",
      "Cache-Control": "private, max-age=31536000, immutable", // a URL muda (?v=) quando a logo muda
    },
  });
}
