"use client";

import { useEffect, useRef, useState } from "react";
import { Icone } from "../icones";

/**
 * Tocador no jeito do WhatsApp: ▶, barra que pula no toque, tempo e a
 * velocidade (1x, 1,5x, 2x) lembrada pra todos os audios. O ogg/opus do
 * WhatsApp nao toca no Safari do iPhone: a 2a fonte e o MP3 que o servidor
 * converte (?como=mp3). Um audio por vez: tocar um pausa os outros.
 */
const VEL = [1, 1.5, 2];
let tocando: HTMLAudioElement | null = null;

function fmt(s: number) {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

export default function PlayerAudio({ src, meu }: { src: string; meu: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [toc, setToc] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [vel, setVel] = useState(() => (typeof window !== "undefined" ? Number(localStorage.getItem("vc_audio_vel")) || 1 : 1));

  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    a.playbackRate = vel;
  }, [vel]);

  function alternar() {
    const a = ref.current;
    if (!a) return;
    if (toc) a.pause();
    else {
      if (tocando && tocando !== a) tocando.pause();
      tocando = a;
      a.play().catch(() => {});
    }
  }
  function pular(e: React.MouseEvent<HTMLDivElement>) {
    const a = ref.current;
    if (!a || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  }
  function trocarVel() {
    const n = VEL[(VEL.indexOf(vel) + 1) % VEL.length];
    setVel(n);
    localStorage.setItem("vc_audio_vel", String(n));
  }
  const pct = dur ? (t / dur) * 100 : 0;
  const cor = meu ? "text-white" : "text-carvao-800";
  return (
    <div className={`flex w-[240px] max-w-full items-center gap-2 ${cor}`}>
      <audio
        ref={ref}
        preload="metadata"
        onPlay={() => setToc(true)}
        onPause={() => setToc(false)}
        onEnded={() => setToc(false)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onDurationChange={(e) => isFinite(e.currentTarget.duration) && setDur(e.currentTarget.duration)}
      >
        <source src={src} />
        <source src={`${src}${src.includes("?") ? "&" : "?"}como=mp3`} type="audio/mpeg" />
      </audio>
      <button type="button" onClick={alternar} aria-label={toc ? "Pausar" : "Tocar"} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meu ? "bg-white/20" : "bg-vitta-500 text-white"} transition active:scale-90`}>
        <Icone nome={toc ? "pausa" : "play"} className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <div role="slider" aria-valuenow={Math.round(pct)} onClick={pular} className={`relative h-6 cursor-pointer`}>
          <div className={`absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full ${meu ? "bg-white/30" : "bg-carvao-200"}`} />
          <div className={`absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full ${meu ? "bg-white" : "bg-vitta-500"}`} style={{ width: `${pct}%` }} />
          <div className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow ${meu ? "bg-white" : "bg-vitta-500"}`} style={{ left: `${pct}%` }} />
        </div>
        <div className={`flex items-center justify-between text-[11px] tabular-nums ${meu ? "text-white/80" : "text-carvao-500"}`}>
          <span>{fmt(toc || t ? t : dur)}</span>
          <button type="button" onClick={trocarVel} className={`rounded-full px-1.5 font-semibold ${meu ? "bg-white/20" : "bg-preenche"}`}>
            {String(vel).replace(".", ",")}×
          </button>
        </div>
      </div>
    </div>
  );
}
