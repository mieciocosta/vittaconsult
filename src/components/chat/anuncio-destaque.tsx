"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Conversa } from "./tipos";
import { pedir } from "./tipos";
import { rotuloDia, hora } from "@/lib/datas";

/**
 * 📣 O anúncio que trouxe o cliente, em destaque no alto da conversa (lição do
 * VittaHub, 20/11: "as meninas não estão conseguindo ver a imagem nem a área
 * que o cliente procura... mesmo olhando, ainda perguntam o que ele quer").
 * A ARTE grande, "veio pelo anúncio que fala sobre X", título e legenda, a
 * mensagem que veio pronta no clique, o lembrete e o botão que ESCREVE a
 * abertura na caixa (nunca envia). Recolher fica lembrado por conversa.
 */
export type AnuncioTela = {
  anuncioId: string | null;
  titulo: string | null;
  texto: string | null;
  url: string | null;
  tipo: string | null;
  mensagem: string | null;
  fotoId: string | null;
  em: string | null;
  toques: number;
  ultimoEm: string | null;
  meta: { nome: string | null; conjunto: string | null; campanha: string | null; titulo: string | null; legenda: string | null; status: string | null } | null;
  assunto: { tema: string | null; area: "CONSULTAS" | "TERAPIAS" | null };
  cliques: { quando: string; anuncioId: string | null; titulo: string | null; nome: string | null }[];
};

const chave = (id: string) => `vc_anuncio_min_${id}`;
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

export function fraseDeAbertura(nome: string, a: AnuncioTela) {
  const primeiro = nome.startsWith("Cliente VC-") ? "" : nome.split(/\s+/)[0];
  const ola = primeiro ? `Olá, ${primeiro}! ` : "Olá! ";
  const sobre = a.assunto.tema ? ` sobre ${a.assunto.tema}` : "";
  return `${ola}Que bom que você chegou pelo nosso anúncio${sobre}. Eu sou da Vittalis Saúde e vou te ajudar: me conta a idade e o que você percebeu, que eu já vejo o melhor horário pra vocês. 💙`;
}

export default function AnuncioDestaque({ conversa, onEscrever }: { conversa: Conversa; onEscrever: (texto: string) => void }) {
  const [a, setA] = useState<AnuncioTela | null | undefined>(undefined);
  const [completo, setCompleto] = useState(false);
  // No celular o quadro nasce recolhido (a conversa tem de aparecer); a escolha da pessoa vale por cima.
  const minimizado = useSyncExternalStore(assinar, () => {
    const v = localStorage.getItem(chave(conversa.id));
    return v === null ? window.matchMedia("(max-width: 1023px)").matches : v === "1";
  }, () => false);
  const alternar = () => { localStorage.setItem(chave(conversa.id), minimizado ? "0" : "1"); ouvintes.forEach((f) => f()); };
  useEffect(() => {
    let vivo = true;
    pedir<{ anuncio: AnuncioTela | null }>(`/api/conversas/${conversa.id}/anuncio`).then((r) => vivo && setA(r.anuncio)).catch(() => vivo && setA(null));
    return () => { vivo = false; };
  }, [conversa.id]);
  // Esc fecha a janela do anuncio completo (premium: tudo que abre, fecha no teclado)
  useEffect(() => {
    if (!completo) return;
    const ao = (e: KeyboardEvent) => e.key === "Escape" && setCompleto(false);
    window.addEventListener("keydown", ao);
    return () => window.removeEventListener("keydown", ao);
  }, [completo]);
  if (!a) return null;
  const area = a.assunto.area ?? conversa.setor;
  const rotuloArea = area === "TERAPIAS" ? "🧩 TERAPIAS" : area === "CONSULTAS" ? "🩺 CONSULTAS" : "📣 ANÚNCIO";
  const cor = area === "TERAPIAS" ? "ring-roxo/40" : "ring-vitta-500/40";
  const titulo = a.meta?.titulo || a.titulo;
  const legenda = a.meta?.legenda || a.texto;
  const nomeAd = a.meta?.nome || a.titulo || (a.anuncioId ? `anúncio ${a.anuncioId}` : "anúncio");

  if (minimizado) {
    return (
      <button type="button" onClick={alternar} data-testid="anuncio-min" className="mx-3 mt-2 flex items-center gap-2 rounded-2xl bg-superficie px-3.5 py-2 text-left text-[13px] text-carvao-700 ring-1 ring-inset ring-separador">
        <span className="font-semibold">📣 Veio por um anúncio{a.assunto.tema ? ` sobre ${a.assunto.tema}` : ""}</span>
        <span className="ml-auto text-[12px] opacity-60">▾ abrir</span>
      </button>
    );
  }
  return (
    <div data-testid="anuncio-destaque" className={`mx-3 mt-2 overflow-hidden rounded-2xl bg-superficie ring-1 ring-inset ${cor} shadow-suave`}>
      <div className="flex items-center justify-between gap-2 bg-preenche px-3.5 py-1.5 text-[11px] font-bold tracking-[0.06em] text-carvao-700">
        <span>{rotuloArea} · CLIENTE VEIO POR UM ANÚNCIO{a.toques > 1 ? ` · ${a.toques} CLIQUES` : ""}</span>
        <button type="button" onClick={alternar} className="rounded-full px-2 py-0.5 font-semibold normal-case tracking-normal text-carvao-500 hover:bg-superficie" aria-label="Recolher o anúncio">⊟ Recolher</button>
      </div>
      <div className="flex gap-3 p-3">
        {a.fotoId ? (
          <button type="button" onClick={() => setCompleto(true)} className="shrink-0 self-start overflow-hidden rounded-xl bg-preenche transition active:scale-[0.98]" aria-label="Ver o anúncio completo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/midia/${a.fotoId}`} alt="Arte do anúncio" className="h-[108px] w-[108px] object-cover lg:h-[160px] lg:w-[160px]" data-testid="anuncio-arte" />
          </button>
        ) : (
          <div className="flex h-[108px] w-[108px] shrink-0 items-center justify-center rounded-xl bg-preenche text-[11px] text-carvao-400 lg:h-[160px] lg:w-[160px]">sem a arte</div>
        )}
        <div className="min-w-0 flex-1 text-[13px] text-carvao-800">
          <p className="font-semibold text-carvao-900">
            Este cliente veio pelo anúncio que fala sobre <b className="text-vitta-700">{a.assunto.tema ?? "o nosso atendimento"}</b>
          </p>
          {titulo ? <p className="mt-0.5 font-medium">{titulo}</p> : null}
          {legenda ? <p className="mt-0.5 line-clamp-2 text-carvao-600 lg:line-clamp-4">{legenda}</p> : null}
          {a.mensagem ? <p className="mt-1 text-[12px] text-carvao-500">💬 Veio pronta no clique: “{a.mensagem.slice(0, 140)}”</p> : null}
          <p className="mt-1.5 rounded-lg bg-emerald-500/10 px-2 py-1 text-[12px] font-semibold text-emerald-800">✅ Ele já sabe o que quer. Não pergunte o que ele procura.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => onEscrever(fraseDeAbertura(conversa.nome, a))} className="botao-primario text-[12px]" data-testid="comecar-anuncio" title="Escreve na caixa uma abertura que fala do anúncio; você confere e envia">Começar pelo anúncio</button>
            <button type="button" onClick={() => setCompleto(true)} className="botao-secundario text-[12px]">Ver anúncio</button>
          </div>
        </div>
      </div>
      {completo ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label="Anúncio completo">
          <button type="button" aria-label="Fechar" onClick={() => setCompleto(false)} className="absolute inset-0 bg-black/40" />
          <div className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-[28px] bg-fundo p-5 shadow-elevado lg:max-w-xl lg:rounded-[28px]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-carvao-900">📣 {nomeAd}</h2>
              <button type="button" onClick={() => setCompleto(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-preenche text-carvao-600" aria-label="Fechar">✕</button>
            </div>
            {a.fotoId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/midia/${a.fotoId}`} alt="Arte do anúncio" className="mb-3 w-full rounded-2xl bg-preenche object-contain" />
            ) : null}
            <dl className="grid gap-1.5 text-[13px] text-carvao-700">
              {a.meta?.campanha ? <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Campanha</dt><dd>{a.meta.campanha}{a.meta.conjunto ? ` · ${a.meta.conjunto}` : ""}{a.meta.status ? ` · ${a.meta.status === "ACTIVE" ? "ativo" : a.meta.status.toLowerCase()}` : ""}</dd></div> : null}
              {titulo ? <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Título</dt><dd>{titulo}</dd></div> : null}
              {legenda ? <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Legenda</dt><dd className="whitespace-pre-wrap">{legenda}</dd></div> : null}
              {a.mensagem ? <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Mensagem que veio no clique</dt><dd>{a.mensagem}</dd></div> : null}
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Cliques</dt><dd>{a.cliques.map((c) => `${rotuloDia(c.quando)} ${hora(c.quando)}${c.nome ? ` · ${c.nome}` : ""}`).join(" · ") || "—"}</dd></div>
              {a.anuncioId ? <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Id do anúncio</dt><dd className="flex items-center gap-2"><code>{a.anuncioId}</code><button type="button" onClick={() => navigator.clipboard?.writeText(a.anuncioId!).catch(() => {})} className="rounded-full bg-preenche px-2 py-0.5 text-[12px]">Copiar</button></dd></div> : null}
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {legenda ? <button type="button" onClick={() => navigator.clipboard?.writeText(legenda).catch(() => {})} className="botao-secundario text-[13px]">📋 Copiar legenda</button> : null}
              {a.url ? <a href={a.url} target="_blank" rel="noreferrer" className="botao-secundario text-[13px]">Ver o anúncio ↗</a> : null}
            </div>
            {!a.meta ? <p className="mt-3 text-[12px] text-carvao-400">Nome da campanha e legenda completa aparecem quando a direção liga a API de anúncios (META_ADS_READ_TOKEN no Railway).</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
