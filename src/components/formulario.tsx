"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icone, type NomeIcone } from "@/components/icones";
import { LIMITE, type CampoLimitado } from "@/lib/limites";
import { MASCARAS, type Mascara } from "@/lib/mascaras";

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

/* ───── linha iOS (16/12, o dono: "não quero que fique igual ao GitHub: botão de
   borda arredondada, botão com nome muito grande") ─────
   - ação de rotina = ÍCONE com dica (BotaoIcone), não pílula com frase;
   - o que é raro mora no menu ⋯ (MenuAcoes), como o menu de contexto do iOS;
   - campo de digitar SEMPRE com limite (e máscara quando é CPF, telefone, valor). */


/** Botão só de ícone, 34 px, com a dica no passar do mouse e no leitor de tela. */
export function BotaoIcone({ icone, dica, onClick, tom = "neutro", href, testid, disabled }: { icone: NomeIcone; dica: string; onClick?: () => void; tom?: "neutro" | "marca" | "perigo"; href?: string; testid?: string; disabled?: boolean }) {
  const cls = `vc-ico ${tom}`;
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={cls} title={dica} aria-label={dica} data-testid={testid}><Icone nome={icone} className="h-[18px] w-[18px]" /></a>;
  return <button type="button" onClick={onClick} disabled={disabled} className={cls} title={dica} aria-label={dica} data-testid={testid}><Icone nome={icone} className="h-[18px] w-[18px]" /></button>;
}

export type ItemMenu = { rotulo: string; icone?: NomeIcone; onClick: () => void; perigo?: boolean; oculto?: boolean };

/** ⋯ abre a lista de ações no jeito do menu de contexto do iOS (vidro, linhas finas, ícone à direita). */
export function MenuAcoes({ itens, dica = "Mais ações", testid }: { itens: ItemMenu[]; dica?: string; testid?: string }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc); };
  }, [aberto]);
  const vis = itens.filter((i) => !i.oculto);
  if (!vis.length) return null;
  return (
    <div ref={raiz} className="relative" data-testid={testid}>
      <button type="button" onClick={() => setAberto((v) => !v)} className="vc-ico" title={dica} aria-label={dica} aria-haspopup="menu" aria-expanded={aberto}>
        <Icone nome="pontos" className="h-[18px] w-[18px]" />
      </button>
      {aberto ? (
        <div role="menu" className="vc-ctx absolute right-0 top-10 z-40 w-[232px] overflow-hidden">
          {vis.map((i) => (
            <button key={i.rotulo} type="button" role="menuitem" onClick={() => { setAberto(false); i.onClick(); }} className={`vc-ctx-item ${i.perigo ? "perigo" : ""}`}>
              <span className="min-w-0 flex-1 text-left">{i.rotulo}</span>
              {i.icone ? <Icone nome={i.icone} className="h-[17px] w-[17px] shrink-0 opacity-80" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Campo de digitar com o limite do banco (`limite`, de lib/limites.ts) e máscara
 * opcional. Perto do limite mostra "faltam N"; o valor que sai pelo onChange já
 * vem mascarado (o servidor tira a máscara).
 */
export function Entrada({ limite, mascara, valor, onValor, multilinha, linhas = 3, className = "", ...resto }: { limite: CampoLimitado; mascara?: Mascara; valor: string; onValor: (v: string) => void; multilinha?: boolean; linhas?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "maxLength">) {
  const max = LIMITE[limite];
  const muda = (v: string) => onValor((mascara ? MASCARAS[mascara](v) : v).slice(0, max));
  const falta = max - valor.length;
  const aviso = !mascara && max >= 60 && falta <= Math.max(10, Math.round(max * 0.1)) ? <span className={`vc-contador ${falta <= 0 ? "cheio" : ""}`}>{falta <= 0 ? "limite" : `faltam ${falta}`}</span> : null;
  const inputMode = mascara === "cpf" || mascara === "telefone" ? "numeric" : mascara === "dinheiro" ? "decimal" : resto.inputMode;
  return (
    <div className="relative min-w-0">
      {multilinha ? (
        <textarea value={valor} onChange={(e) => muda(e.target.value)} maxLength={max} rows={linhas} className={`campo ${className}`} placeholder={resto.placeholder} id={resto.id} autoFocus={resto.autoFocus} aria-label={resto["aria-label"]} />
      ) : (
        <input {...resto} inputMode={inputMode} value={valor} onChange={(e) => muda(e.target.value)} maxLength={max} className={`campo ${className}`} />
      )}
      {aviso}
    </div>
  );
}
