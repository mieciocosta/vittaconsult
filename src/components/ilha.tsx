"use client";

import { useEffect, useRef, useState } from "react";
import { Icone } from "./icones";

type Aviso = { texto: string; erro?: boolean; desfazer?: () => Promise<void> | void };

/** Qualquer tela avisa assim: avisar("Transferida pra Danielle"). */
export function avisar(texto: string, opts: { erro?: boolean; desfazer?: () => Promise<void> | void } = {}) {
  window.dispatchEvent(new CustomEvent<Aviso>("vc-ilha", { detail: { texto, ...opts } }));
}

/**
 * A Dynamic Island do VittaGestão: o "feito" sai de uma pilula preta no alto,
 * que cresce com o recado e encolhe sozinha. Com Desfazer, substitui o
 * "tem certeza?".
 */
export default function Ilha() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [aberta, setAberta] = useState(false);
  const [largura, setLargura] = useState(126);
  const texto = useRef<HTMLSpanElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ao = (ev: Event) => {
      const a = (ev as CustomEvent<Aviso>).detail;
      setAviso(a);
      setAberta(true);
      setLargura(126);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setLargura(126);
        setTimeout(() => setAberta(false), 260);
      }, a.erro ? 7000 : 4800);
    };
    window.addEventListener("vc-ilha", ao);
    return () => window.removeEventListener("vc-ilha", ao);
  }, []);

  useEffect(() => {
    if (!aberta || !aviso) return;
    const r = requestAnimationFrame(() => {
      const nat = 8 + 32 + 10 + (texto.current?.scrollWidth ?? 0) + 10 + (aviso.desfazer ? (botao.current?.offsetWidth ?? 0) + 6 : 14);
      setLargura(Math.min(window.innerWidth - 24, 560, nat));
    });
    return () => cancelAnimationFrame(r);
  }, [aviso, aberta]);

  async function aoDesfazer() {
    if (!aviso?.desfazer) return;
    const d = aviso.desfazer;
    setAviso({ texto: "Desfazendo…" });
    try {
      await d();
      avisar("Desfeito");
    } catch (e) {
      avisar((e as Error).message || "Não deu pra desfazer", { erro: true });
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-1/2 top-[calc(10px+env(safe-area-inset-top,0px))] z-[90] flex h-[46px] items-center gap-2.5 overflow-hidden rounded-full bg-black pl-2 pr-1.5 text-white shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)] transition-[width,transform,opacity] duration-500 ease-mola ${
        aberta ? "pointer-events-auto -translate-x-1/2 scale-100 opacity-100" : "pointer-events-none -translate-x-1/2 scale-75 opacity-0"
      }`}
      style={{ width: largura }}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${aviso?.erro ? "bg-[#ff453a]" : "bg-[#30d158]"}`}>
        <Icone nome={aviso?.erro ? "alerta" : "check"} className="h-[18px] w-[18px] [stroke-width:2.6]" />
      </span>
      <span ref={texto} className={`min-w-0 flex-1 truncate text-[15px] font-medium transition-opacity delay-100 duration-200 ${aberta ? "opacity-100" : "opacity-0"}`}>
        {aviso?.texto}
      </span>
      {aviso?.desfazer ? (
        <button ref={botao} onClick={aoDesfazer} className="shrink-0 rounded-full bg-white/12 px-3 py-1.5 text-[15px] font-semibold text-[#5fe5ea]">
          Desfazer
        </button>
      ) : null}
    </div>
  );
}
