import Link from "next/link";

/** Cartão de número do Início/Financeiro. Com `href`, o cartão inteiro vira link para a tela de detalhe. */
export function Indicador({ rotulo, valor, detalhe, destaque, href, ajuda }: { rotulo: string; valor: string; detalhe?: string; destaque?: boolean; href?: string; ajuda?: React.ReactNode }) {
  const classe = `block h-full rounded-xl p-4 shadow-sm transition ${destaque ? "bg-marinho text-white" : "card"} ${href ? (destaque ? "hover:bg-marinho-2" : "hover:border-turquesa hover:shadow-md") : ""}`;
  const conteudo = (
    <>
      <div className={`flex items-center justify-between text-xs font-semibold uppercase tracking-wide ${destaque ? "text-turquesa-claro" : "text-slate-500"}`}>
        <span>{rotulo}</span>
        {href && <span aria-hidden className="opacity-60">→</span>}
      </div>
      <div className="mt-1 text-xl font-bold">{valor}</div>
      {detalhe && <div className={`text-xs ${destaque ? "text-white/60" : "text-slate-400"}`}>{detalhe}</div>}
    </>
  );
  const cartao = href ? <Link href={href} className={classe}>{conteudo}</Link> : <div className={classe}>{conteudo}</div>;
  if (!ajuda) return cartao;
  return <div className="relative h-full">{cartao}<div className={`absolute top-2.5 ${href ? "right-8" : "right-3"}`}>{ajuda}</div></div>;
}
