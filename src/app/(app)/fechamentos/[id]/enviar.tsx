"use client";

import { useState } from "react";
import { marcarEnviado } from "../acoes";

type Props = {
  id: string;
  clinica: string;
  mes: string; // "Dezembro de 2026"
  total: string; // "R$ 1.234,00"
  /** "Total" ou "Total pendente" (quando parte já foi paga). */
  totalRotulo: string;
  vencimento: string | null;
  telefone: string | null;
  email: string | null;
  empresa: string;
  /** Linhas de "como pagar" já prontas (ex.: "Pix: 123"). Vazio se tudo pago ou nada escolhido. */
  comoPagar: string[];
  /** Formas escolhidas, para o PDF anexado sair igual ao que está na tela. */
  pg: string;
  jaEnviado: boolean;
};

/**
 * Envio do fechamento ao cliente.
 * - Celular: abre o menu de compartilhar do aparelho já com o PDF anexado (escolha o WhatsApp).
 * - Computador: baixa o PDF e abre a conversa do WhatsApp / o e-mail com a mensagem pronta; é só anexar e enviar.
 * Depois de enviar, o status muda de "rascunho" para "enviado" (e pode ser mudado de volta no formulário).
 */
export function EnviarFechamento(p: Props) {
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const nomeArquivo = `Radial Vet - ${p.clinica} - ${p.mes}.pdf`.replace(/[\\/:*?"<>|]/g, "");
  const texto =
    `Olá! Segue o fechamento de ${p.mes} da ${p.clinica} (${p.empresa}).\n` +
    `${p.totalRotulo}: ${p.total}` +
    (p.vencimento ? `\nVencimento: ${p.vencimento}` : "") +
    (p.comoPagar.length ? `\nDados para pagamento:\n${p.comoPagar.join("\n")}` : "") +
    `\nSe notar qualquer divergência, é só me avisar. Obrigado!`;

  async function pegarPdf() {
    const r = await fetch(`/fechamentos/${p.id}/pdf?pg=${encodeURIComponent(p.pg)}`);
    if (!r.ok) throw new Error("Falha ao gerar o PDF");
    return new File([await r.blob()], nomeArquivo, { type: "application/pdf" });
  }
  function baixar(arquivo: File) {
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement("a");
    a.href = url;
    a.download = arquivo.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function registrar() {
    if (!p.jaEnviado) await marcarEnviado(p.id);
  }

  async function whatsapp() {
    setOcupado(true);
    setMsg({ tipo: "info", texto: "Preparando o PDF..." });
    try {
      const teste = new File([""], "a.pdf", { type: "application/pdf" });
      const podeCompartilhar = typeof navigator.canShare === "function" && navigator.canShare({ files: [teste] });
      const numero = (p.telefone ?? "").replace(/\D/g, "");
      const destino = numero.length >= 10 ? (numero.startsWith("55") ? numero : "55" + numero) : "";

      if (podeCompartilhar) {
        const arquivo = await pegarPdf();
        await navigator.share({ files: [arquivo], text: texto, title: nomeArquivo });
        await registrar();
        setMsg({ tipo: "ok", texto: "Enviado pelo compartilhamento do aparelho." });
      } else {
        const janela = window.open(`https://wa.me/${destino}?text=${encodeURIComponent(texto)}`, "_blank"); // abre já, antes do download
        baixar(await pegarPdf());
        await registrar();
        setMsg({
          tipo: "ok",
          texto: janela
            ? "PDF baixado e WhatsApp aberto com a mensagem pronta. Anexe o PDF na conversa e envie."
            : "PDF baixado, mas o navegador bloqueou a janela do WhatsApp. Libere pop-ups para este site e tente de novo.",
        });
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setMsg(null); // fechou o menu de compartilhar: não conta como envio
      else setMsg({ tipo: "erro", texto: "Não foi possível preparar o envio. Tente baixar o PDF e enviar manualmente." });
    } finally {
      setOcupado(false);
    }
  }

  async function email() {
    setOcupado(true);
    try {
      baixar(await pegarPdf());
      const assunto = `Fechamento ${p.mes} - ${p.clinica} (${p.empresa})`;
      window.location.href = `mailto:${p.email ?? ""}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`;
      await registrar();
      setMsg({ tipo: "ok", texto: "PDF baixado e e-mail aberto com a mensagem pronta. Anexe o PDF e envie." });
    } catch {
      setMsg({ tipo: "erro", texto: "Não foi possível preparar o e-mail." });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="card space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-bold text-marinho">Enviar para a clínica</h2>
        <button type="button" onClick={whatsapp} disabled={ocupado} className="btn-primario">WhatsApp</button>
        <button type="button" onClick={email} disabled={ocupado} className="btn-secundario">E-mail</button>
      </div>
      <p className="text-xs text-slate-400">
        {p.telefone ? `WhatsApp: ${p.telefone}` : "Clínica sem telefone cadastrado (você escolhe o contato na hora)"} ·{" "}
        {p.email ? `E-mail: ${p.email}` : "sem e-mail cadastrado"}. Ao enviar, o status vira &quot;Enviado p/ conferência&quot;.
      </p>
      {msg && (
        <p className={`rounded-lg p-2 text-sm ${msg.tipo === "ok" ? "bg-emerald-50 text-emerald-700" : msg.tipo === "erro" ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-600"}`}>
          {msg.texto}
        </p>
      )}
    </section>
  );
}
