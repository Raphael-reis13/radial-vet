import { exigirUsuario } from "@/lib/dados";
import { gerarExcelRepasse } from "@/lib/excel";
import { carregarRepasses, nomeArquivoRepasse, periodoValido } from "@/lib/repasse";

/** Excel do repasse aos laudistas. Parâmetros: de, ate (AAAA-MM-DD) e, opcional, laudista (id). */
export async function GET(req: Request) {
  await exigirUsuario();
  const u = new URL(req.url).searchParams;
  const de = u.get("de"), ate = u.get("ate");
  if (!periodoValido(de, ate)) return new Response("Período inválido (use de e ate no formato AAAA-MM-DD)", { status: 400 });
  const dados = await carregarRepasses(de, ate!, u.get("laudista"));
  const xlsx = await gerarExcelRepasse(dados);
  const nome = nomeArquivoRepasse(dados.grupos.length === 1 && u.get("laudista") ? dados.grupos[0].laudista.nome : "laudistas", de, ate!);
  return new Response(Buffer.from(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}.xlsx"; filename*=UTF-8''${encodeURIComponent(nome)}.xlsx`,
      "Cache-Control": "private, no-store",
    },
  });
}
