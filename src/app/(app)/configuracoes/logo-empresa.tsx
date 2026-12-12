"use client";

import { useActionState, useState } from "react";
import { removerLogo, salvarLogo, type EstadoLogo } from "../marca-acoes";

const MAX_BYTES = 700 * 1024;

/** Envio e remoção da logo da empresa (aparece no menu, nos PDFs e nos Excels). Só o administrador altera. */
export function LogoEmpresa({ versao, admin }: { versao: string | null; admin: boolean }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);

  function escolher(f: File | null) {
    if (previa) URL.revokeObjectURL(previa);
    setArquivo(f);
    setPrevia(f ? URL.createObjectURL(f) : null);
  }

  // Depois de salvar, a logo nova vem do servidor: a prévia local sai de cena.
  const [estado, enviar, pendente] = useActionState<EstadoLogo, FormData>(async (_, f) => {
    const r = await salvarLogo({}, f);
    if (r.ok) escolher(null);
    return r;
  }, {});

  const grande = arquivo ? arquivo.size > MAX_BYTES : false;
  const kb = arquivo ? Math.max(1, Math.round(arquivo.size / 1024)) : 0;

  return (
    <div className="space-y-2 sm:col-span-2">
      <label className="rotulo">Logo da empresa</label>
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 p-3">
        <div className="flex h-20 w-48 items-center justify-center rounded-lg bg-marinho p-2">
          {previa || versao ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previa ?? `/marca/logo?v=${encodeURIComponent(versao ?? "")}`}
              alt={previa ? "Prévia da logo escolhida" : "Logo atual"}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <span className="text-xs text-white/60">Sem logo</span>
          )}
        </div>
        {admin && (
          <div className="space-y-2">
            <form action={enviar} className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                name="logo"
                accept="image/png,image/jpeg"
                required
                className="text-sm"
                onChange={(e) => escolher(e.target.files?.[0] ?? null)}
              />
              <button className="btn-primario" disabled={pendente || grande || !arquivo}>
                {pendente ? "Enviando..." : "Enviar logo"}
              </button>
            </form>
            {arquivo && !grande && (
              <p className="text-sm text-slate-600">
                Escolhida: <b>{arquivo.name}</b> ({kb} KB). Confira a prévia e clique em <b>Enviar logo</b> para salvar.
              </p>
            )}
            {grande && <p className="text-sm text-red-600">Essa imagem tem {kb} KB, acima do limite de 700 KB.</p>}
            {versao && (
              <form action={removerLogo}>
                <button className="text-sm text-red-600 hover:underline">Remover logo</button>
              </form>
            )}
            {estado.erro && <p className="text-sm text-red-600">{estado.erro}</p>}
            {estado.ok && !arquivo && <p className="text-sm text-emerald-700">{estado.ok}</p>}
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400">PNG ou JPG, até 700 KB. Fundo transparente e letras claras ficam melhores, porque o cabeçalho é azul-marinho. A logo fica guardada no banco, não no código.</p>
    </div>
  );
}
