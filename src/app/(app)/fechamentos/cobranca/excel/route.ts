import { exigirUsuario } from "@/lib/dados";
import { gerarExcelFechamento } from "@/lib/excel";
import { carregarPrevia, mesValido, nomeArquivo } from "@/lib/fechamento";
import { lerFormas } from "@/lib/forma-cobranca";

export async function GET(req: Request) {
  await exigirUsuario();
  const u = new URL(req.url);
  const clinica = u.searchParams.get("clinica") ?? "";
  const mes = u.searchParams.get("mes");
  if (!clinica || !mesValido(mes)) return new Response("Informe a clínica e o mês.", { status: 400 });
  const dados = await carregarPrevia(clinica, mes);
  if (!dados) return new Response("Clínica não encontrada", { status: 404 });
  const xlsx = await gerarExcelFechamento(dados, { formas: lerFormas(u.searchParams.get("pg"), dados.config) });
  const nome = nomeArquivo(dados.clinica.nome, mes);
  return new Response(Buffer.from(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(nome)}.xlsx"; filename*=UTF-8''${encodeURIComponent(nome)}.xlsx`,
      "Cache-Control": "private, no-store",
    },
  });
}
