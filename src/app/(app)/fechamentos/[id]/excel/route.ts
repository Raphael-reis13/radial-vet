import { exigirUsuario } from "@/lib/dados";
import { gerarExcelFechamento } from "@/lib/excel";
import { carregarFechamento, nomeArquivo } from "@/lib/fechamento";
import { lerFormas } from "@/lib/forma-cobranca";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const dados = await carregarFechamento(id);
  if (!dados) return new Response("Fechamento não encontrado", { status: 404 });
  const xlsx = await gerarExcelFechamento(dados, { formas: lerFormas(new URL(req.url).searchParams.get("pg"), dados.config) });
  const nome = nomeArquivo(dados.clinica.nome, dados.fechamento.mes);
  return new Response(Buffer.from(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}.xlsx"; filename*=UTF-8''${encodeURIComponent(nome)}.xlsx`,
      "Cache-Control": "private, no-store",
    },
  });
}
