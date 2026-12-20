"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FORMAS_COBRANCA, paramFormas, type FormaCobranca } from "@/lib/forma-cobranca";

/**
 * "Como pagar" do PDF: marque as formas que a clínica poderá usar. A escolha vai na própria página (?pg=...)
 * e vale para o PDF, o Excel e a mensagem de WhatsApp/e-mail daquela tela.
 */
export function SeletorFormas({ atuais, semDados }: { atuais: FormaCobranca[]; semDados: FormaCobranca[] }) {
  const router = useRouter();
  const path = usePathname();
  const busca = useSearchParams();

  function alternar(id: FormaCobranca) {
    const novas = atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id];
    const q = new URLSearchParams(busca.toString());
    q.set("pg", paramFormas(FORMAS_COBRANCA.map((f) => f.id).filter((x) => novas.includes(x))));
    router.replace(`${path}?${q.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-sm font-semibold text-marinho">Dados para pagamento (aparecem no PDF):</span>
        {FORMAS_COBRANCA.map((f) => (
          <label key={f.id} className="flex cursor-pointer items-center gap-1.5 text-sm">
            <input type="checkbox" checked={atuais.includes(f.id)} onChange={() => alternar(f.id)} className="h-4 w-4 accent-turquesa" />
            {f.rotulo}
          </label>
        ))}
      </div>
      {semDados.some((id) => atuais.includes(id)) && (
        <p className="text-xs text-amber-700">
          {semDados.filter((id) => atuais.includes(id)).map((id) => (id === "pix" ? "Pix" : "Transferência")).join(" e ")} marcado, mas sem dados cadastrados: não vai aparecer no PDF.{" "}
          <Link href="/configuracoes" className="underline">Cadastrar em Configurações</Link>
        </p>
      )}
    </div>
  );
}
