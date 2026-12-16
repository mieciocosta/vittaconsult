"use client";

import { useState } from "react";
import { Icone } from "../icones";
import PlayerAudio from "./player-audio";
import { hora } from "@/lib/datas";
import type { Mensagem } from "./tipos";

/** ✓ enviada, ✓✓ entregue, ✓✓ azul lida (o jeito do WhatsApp). */
function Ticks({ status }: { status: Mensagem["status"] }) {
  if (status === "PENDENTE") return <span className="inline-block h-3 w-3 animate-spin rounded-full border border-white/50 border-t-white" aria-label="Enviando" />;
  if (status === "FALHOU") return <span aria-label="Não enviada">⚠️</span>;
  const dois = status === "ENTREGUE" || status === "LIDA";
  return (
    <svg viewBox="0 0 20 12" className={`h-3 w-5 ${status === "LIDA" ? "text-[#53bdeb]" : "text-white/80"}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label={status === "LIDA" ? "Lida" : dois ? "Entregue" : "Enviada"}>
      <path d="m1.5 6.5 3.5 3.5 6-7" />
      {dois ? <path d="m8.5 10 7-8" /> : null}
    </svg>
  );
}

const TAM = (b: number | null) => (b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function Balao({
  m,
  anterior,
  onReenviar,
  onReagir,
  onResponder,
  onAbrirMidia,
  citada,
}: {
  m: Mensagem;
  anterior: Mensagem | null;
  onReenviar: (m: Mensagem) => void;
  onReagir: (m: Mensagem, emoji: string) => void;
  onResponder: (m: Mensagem) => void;
  onAbrirMidia: (m: Mensagem) => void;
  citada: Mensagem | null;
}) {
  const [menu, setMenu] = useState(false);
  const meu = m.direcao === "SAIDA";
  const src = m.midiaId ? `/api/midia/${m.midiaId}` : null;

  if (m.tipo === "SISTEMA") {
    return (
      <div className="my-2 flex justify-center px-6">
        <span className="whitespace-pre-line rounded-2xl bg-preenche px-3 py-1.5 text-center text-[12px] text-carvao-500">{m.texto}</span>
      </div>
    );
  }

  const seguido = anterior && anterior.direcao === m.direcao && anterior.tipo !== "SISTEMA" && new Date(m.criadaEm).getTime() - new Date(anterior.criadaEm).getTime() < 3 * 60000;
  const nota = m.tipo === "NOTA";
  const fundo = nota
    ? "vc-nota"
    : meu
      ? "bg-[#0a9ea8] text-white"
      : "bg-superficie text-carvao-900 shadow-suave";

  const corpo = () => {
    if (m.apagada) return <p className="italic opacity-70">🚫 Mensagem apagada</p>;
    switch (m.tipo) {
      case "IMAGEM":
      case "FIGURINHA":
        return src ? (
          <button type="button" onClick={() => onAbrirMidia(m)} className="block overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={m.texto ?? "Foto"} loading="lazy" className={`${m.tipo === "FIGURINHA" ? "h-36 w-36 object-contain" : "max-h-[340px] max-w-full object-cover"}`} />
          </button>
        ) : null;
      case "AUDIO":
        return src ? <PlayerAudio src={src} meu={meu && !nota} /> : null;
      case "VIDEO":
        return src ? <video src={src} controls preload="metadata" playsInline className="max-h-[340px] max-w-full rounded-xl" /> : null;
      case "DOCUMENTO":
        return src ? (
          <a href={`${src}?baixar=1`} target="_blank" rel="noreferrer" className={`flex items-center gap-3 rounded-xl p-2.5 ${meu ? "bg-white/15" : "bg-preenche"}`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${meu ? "bg-white/20" : "bg-rose-500/15 text-rose-600"}`}>
              <Icone nome="arquivo" className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{m.arquivoNome ?? "Documento"}</span>
              <span className="block text-[12px] opacity-70">
                {(m.midiaMime ?? "").split("/")[1]?.toUpperCase().slice(0, 8)} {TAM(m.midiaTamanho)}
              </span>
            </span>
          </a>
        ) : null;
      case "LOCALIZACAO": {
        const d = m.dados as { latitude?: number; longitude?: number } | null;
        return d?.latitude != null ? (
          <a href={`https://maps.google.com/?q=${d.latitude},${d.longitude}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium underline">
            <Icone nome="pino" className="h-4 w-4" /> Abrir no mapa
          </a>
        ) : null;
      }
      default:
        return null;
    }
  };

  return (
    <div className={`group vc-balao-entra relative flex ${meu ? "origin-bottom-right justify-end" : "origin-bottom-left justify-start"} ${seguido ? "mt-0.5" : "mt-2.5"}`}>
      <div className={`relative max-w-[82%] rounded-[18px] px-3 py-2 text-[15px] leading-snug sm:max-w-[70%] ${fundo} ${meu ? (seguido ? "" : "rounded-tr-md") : seguido ? "" : "rounded-tl-md"}`}>
        {nota ? <p className="mb-1 text-[11px] font-bold uppercase tracking-wide opacity-70">📝 Nota interna · só a equipe vê</p> : null}
        {meu && !nota && m.autorNome && !seguido ? <p className="mb-0.5 text-[12px] font-semibold text-white/85">{m.autorNome}</p> : null}
        {m.tipo === "MODELO" ? <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide opacity-70">📨 Modelo aprovado pela Meta</p> : null}
        {citada ? (
          <div className={`mb-1.5 rounded-lg border-l-4 px-2.5 py-1.5 text-[13px] ${meu ? "border-white/60 bg-white/15" : "border-vitta-500 bg-preenche"}`}>
            <p className="truncate opacity-90">{citada.texto || citada.arquivoNome || (citada.tipo === "AUDIO" ? "🎤 Áudio" : citada.tipo === "IMAGEM" ? "📷 Foto" : "Mensagem")}</p>
          </div>
        ) : null}
        {corpo()}
        {m.texto && m.tipo !== "LOCALIZACAO" && !m.apagada ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.texto}</p> : null}
        <div className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${nota ? "opacity-60" : meu ? "text-white/75" : "text-carvao-400"}`}>
          {m.editada ? <span>editada ·</span> : null}
          <span>{hora(m.criadaEm)}</span>
          {meu && !nota ? <Ticks status={m.status} /> : null}
        </div>
        {m.reacaoCliente || m.reacaoEquipe ? (
          <div className={`absolute -bottom-3 ${meu ? "left-2" : "right-2"} flex gap-0.5 rounded-full bg-superficie px-1.5 py-0.5 text-[13px] shadow-suave`}>
            {m.reacaoCliente ? <span>{m.reacaoCliente}</span> : null}
            {m.reacaoEquipe ? <span>{m.reacaoEquipe}</span> : null}
          </div>
        ) : null}
        {m.status === "FALHOU" ? (
          <div className="mt-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-[12px]">
            <p className="font-semibold">❌ Não enviado</p>
            <p className="opacity-90">{m.erro}</p>
            <button type="button" onClick={() => onReenviar(m)} className="mt-1 rounded-full bg-white/25 px-3 py-1 font-semibold">🔁 Reenviar</button>
          </div>
        ) : null}
      </div>
      {!nota && !m.apagada ? (
        <div className={`relative self-center ${meu ? "order-first mr-1" : "ml-1"}`}>
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Opções da mensagem" className="flex h-7 w-7 items-center justify-center rounded-full text-carvao-400 opacity-0 transition group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-60">
            <Icone nome="pontos" className="h-4 w-4" />
          </button>
          {menu ? (
            <div className={`absolute top-8 z-10 flex items-center gap-1 rounded-full bg-superficie p-1 shadow-elevado ${meu ? "right-0" : "left-0"}`} onMouseLeave={() => setMenu(false)}>
              {["👍", "❤️", "😂", "🙏", "👏"].map((e) => (
                <button key={e} type="button" onClick={() => { onReagir(m, e); setMenu(false); }} className="h-8 w-8 rounded-full text-[18px] transition hover:bg-preenche active:scale-90">{e}</button>
              ))}
              <button type="button" onClick={() => { onResponder(m); setMenu(false); }} className="rounded-full px-2.5 py-1 text-[13px] font-semibold text-carvao-700 hover:bg-preenche">Responder</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
