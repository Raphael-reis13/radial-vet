import { exigirUsuario } from "@/lib/dados";
import { carregarPrevia, mesValido, nomeArquivo } from "@/lib/fechamento";
import { gerarPdfFechamento } from "@/lib/pdf-fechamento";
import { lerFormas } from "@/lib/forma-cobranca";

export async function GET(req: Request) {
  await exigirUsuario();
  const u = new URL(req.url);
  const clinica = u.searchParams.get("clinica") ?? "";
  const mes = u.searchParams.get("mes");
  if (!clinica || !mesValido(mes)) return new Response("Informe a clínica e o mês.", { status: 400 });
  const dados = await carregarPrevia(clinica, mes);
  if (!dados) return new Response("Clínica não encontrada", { status: 404 });
  const pdf = await gerarPdfFechamento(dados, { formas: lerFormas(u.searchParams.get("pg"), dados.config) });
  const nome = nomeArquivo(dados.clinica.nome, mes);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${encodeURIComponent(nome)}.pdf"; filename*=UTF-8''${encodeURIComponent(nome)}.pdf`,
      "Cache-Control": "private, no-store",
    },
  });
}
