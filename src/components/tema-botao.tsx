"use client";

import { useState } from "react";
import { Icone } from "./icones";

type Tema = "auto" | "light" | "dark";
const ORDEM: Tema[] = ["auto", "light", "dark"];
const NOME: Record<Tema, string> = { auto: "Automático", light: "Claro", dark: "Escuro" };

/**
 * Claro, escuro ou automatico (segue o aparelho). A escolha vai num COOKIE,
 * nao no localStorage: o servidor le o cookie e ja manda a pagina com o tema
 * certo. Com localStorage a pagina abriria clara e piscaria pro escuro.
 */
export default function TemaBotao({ inicial, compacto = false }: { inicial: Tema; compacto?: boolean }) {
  const [tema, setTema] = useState<Tema>(inicial);

  function trocar() {
    const proximo = ORDEM[(ORDEM.indexOf(tema) + 1) % ORDEM.length];
    const aplicar = () => {
      const raiz = document.documentElement;
      if (proximo === "auto") delete raiz.dataset.theme;
      else raiz.dataset.theme = proximo;
      setTema(proximo);
    };
    document.cookie = `vc_tema=${proximo}; path=/; max-age=31536000; samesite=lax`;
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & { startViewTransition?: (f: () => void) => { ready: Promise<void> } };
    if (doc.startViewTransition && !reduz) doc.startViewTransition(aplicar).ready.catch(() => {});
    else aplicar();
  }

  const icone = tema === "auto" ? "auto" : tema === "light" ? "sol" : "lua";
  return (
    <button
      type="button"
      onClick={trocar}
      title={`Tema: ${NOME[tema]}. Toque pra trocar`}
      aria-label={`Tema ${NOME[tema]}. Trocar tema`}
      className="flex h-9 items-center gap-1.5 rounded-xl bg-preenche px-2.5 text-[13px] font-semibold text-carvao-600 transition duration-200 ease-mola active:scale-95"
    >
      <Icone nome={icone} className="h-[18px] w-[18px]" />
      {compacto ? null : <span className="hidden sm:inline">{NOME[tema]}</span>}
    </button>
  );
}
