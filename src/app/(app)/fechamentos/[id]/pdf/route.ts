import { exigirUsuario } from "@/lib/dados";
import { carregarFechamento, nomeArquivo } from "@/lib/fechamento";
import { lerFormas } from "@/lib/forma-cobranca";
import { gerarPdfFechamento } from "@/lib/pdf-fechamento";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const dados = await carregarFechamento(id);
  if (!dados) return new Response("Fechamento não encontrado", { status: 404 });
  const pdf = await gerarPdfFechamento(dados, { formas: lerFormas(new URL(req.url).searchParams.get("pg"), dados.config) });
  const nome = nomeArquivo(dados.clinica.nome, dados.fechamento.mes);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${encodeURIComponent(nome)}.pdf"; filename*=UTF-8''${encodeURIComponent(nome)}.pdf`,
      "Cache-Control": "private, no-store",
    },
  });
}
