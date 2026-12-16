"use client";

import type { ReactNode } from "react";

/**
 * 🧩 Peças de formulário do VittaConsult (UX, 16/12, pedido do dono: "intuitivo,
 * evitar digitar muito; atendimento tem que ser rápido, prático e eficiente").
 * Regras que todas as telas seguem (docs/ux.md):
 *  - todo campo tem RÓTULO visível em cima (placeholder não é rótulo);
 *  - o que tem escolha vira toque (Escolhas / Segmento / Contador), digitar é a exceção;
 *  - nada corta: a grade quebra linha (`vc-grade`) e o campo tem largura mínima.
 */

export function Campo({ rotulo, dica, opcional, erro, children, className = "", htmlFor }: { rotulo: string; dica?: ReactNode; opcional?: boolean; erro?: string | null; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={`vc-campo min-w-0 ${className}`}>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-1.5 text-[13px] font-semibold text-carvao-700">
        <span className="min-w-0">{rotulo}</span>
        {opcional ? <span className="text-[11px] font-medium text-carvao-400">opcional</span> : null}
      </label>
      {children}
      {erro ? <p className="mt-1 text-[12px] font-medium text-rose-600">{erro}</p> : dica ? <p className="mt-1 text-[12px] leading-snug text-carvao-500">{dica}</p> : null}
    </div>
  );
}

export type Opcao<T extends string = string> = { v: T; r: ReactNode; dica?: string; desabilitada?: boolean };

/** Chips: várias opções, uma escolhida (ou nenhuma, com `limpar`). Quebra linha, nunca corta. */
export function Escolhas<T extends string>({ opcoes, valor, onChange, limpar, tamanho = "md", testid }: { opcoes: Opcao<T>[]; valor: T | "" | null; onChange: (v: T | "") => void; limpar?: boolean; tamanho?: "sm" | "md"; testid?: string }) {
  const base = tamanho === "sm" ? "px-2.5 py-1 text-[12.5px]" : "px-3 py-1.5 text-[13px]";
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" data-testid={testid}>
      {opcoes.map((o) => {
        const sel = valor === o.v;
        return (
          <button key={o.v} type="button" role="radio" aria-checked={sel} disabled={o.desabilitada} title={o.dica} onClick={() => onChange(sel && limpar ? "" : o.v)} className={`vc-chip ${base} ${sel ? "sel" : ""}`}>
            {o.r}
          </button>
        );
      })}
    </div>
  );
}

/** Segmento (iOS): 2 a 4 opções que dividem a largura toda. */
export function Segmento<T extends string>({ opcoes, valor, onChange, testid }: { opcoes: Opcao<T>[]; valor: T | "" | null; onChange: (v: T) => void; testid?: string }) {
  return (
    <div className="vc-seg flex gap-0.5" role="radiogroup" data-testid={testid}>
      {opcoes.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={valor === o.v} disabled={o.desabilitada} title={o.dica} onClick={() => onChange(o.v)} className={`min-w-0 flex-1 px-2 py-1.5 text-[13px] font-semibold ${valor === o.v ? "" : "text-carvao-600"}`}>
          <span className="block truncate">{o.r}</span>
        </button>
      ))}
    </div>
  );
}

/** − n ＋: número pequeno sem digitar (parcelas, quantidade). */
export function Contador({ valor, min = 1, max = 12, onChange, sufixo, testid }: { valor: number; min?: number; max?: number; onChange: (n: number) => void; sufixo?: (n: number) => string; testid?: string }) {
  return (
    <div className="inline-flex h-10 items-center rounded-xl bg-preenche" data-testid={testid}>
      <button type="button" aria-label="Menos" disabled={valor <= min} onClick={() => onChange(Math.max(min, valor - 1))} className="h-10 w-10 text-[18px] text-carvao-700 disabled:opacity-30">−</button>
      <span className="min-w-[72px] text-center text-[14px] font-semibold tabular-nums text-carvao-900">{sufixo ? sufixo(valor) : valor}</span>
      <button type="button" aria-label="Mais" disabled={valor >= max} onClick={() => onChange(Math.min(max, valor + 1))} className="h-10 w-10 text-[18px] text-carvao-700 disabled:opacity-30">＋</button>
    </div>
  );
}

/** Rótulo numerado de uma etapa do formulário ("1 · Quem e quando"). */
export function Etapa({ n, titulo, dica }: { n: number; titulo: string; dica?: string }) {
  return (
    <div className="mt-1 flex items-center gap-2.5">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-botao text-[12px] font-bold text-white">{n}</span>
      <h3 className="text-[15px] font-semibold text-carvao-900">{titulo}</h3>
      {dica ? <span className="min-w-0 truncate text-[12px] text-carvao-500">{dica}</span> : null}
    </div>
  );
}
