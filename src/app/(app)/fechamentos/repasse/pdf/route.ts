import { exigirUsuario } from "@/lib/dados";
import { gerarPdfRepasse } from "@/lib/pdf-repasse";
import { carregarRepasses, nomeArquivoRepasse, periodoValido } from "@/lib/repasse";

/** PDF do repasse a UM laudista. Parâmetros: de, ate (AAAA-MM-DD) e laudista (id). */
export async function GET(req: Request) {
  await exigirUsuario();
  const u = new URL(req.url).searchParams;
  const de = u.get("de"), ate = u.get("ate"), laudista = u.get("laudista");
  if (!periodoValido(de, ate) || !laudista) return new Response("Informe de, ate e laudista", { status: 400 });
  const dados = await carregarRepasses(de, ate!, laudista);
  const grupo = dados.grupos[0];
  if (!grupo) return new Response("Esse laudista não tem laudos no período", { status: 404 });
  const pdf = await gerarPdfRepasse(dados, grupo);
  const nome = nomeArquivoRepasse(grupo.laudista.nome, de, ate!);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${encodeURIComponent(nome)}.pdf"; filename*=UTF-8''${encodeURIComponent(nome)}.pdf`,
      "Cache-Control": "private, no-store",
    },
  });
}
