"use client";

import { useEffect, useRef, useState } from "react";
import { Icone } from "../icones";
import PlayerAudio from "./player-audio";

/**
 * Gravar audio como no WhatsApp: toca no microfone, grava, PARA e ouve antes
 * de mandar (fase de revisao do VittaHub), apaga ou envia. O navegador grava
 * em webm (Chrome) ou mp4 (Safari); o servidor converte pra nota de voz.
 */
export default function Gravador({ onEnviar, onCancelar }: { onEnviar: (blob: Blob) => Promise<void>; onCancelar: () => void }) {
  const [fase, setFase] = useState<"pedindo" | "gravando" | "revisao" | "enviando" | "erro">("pedindo");
  const [seg, setSeg] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const pedacos = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: 48000, echoCancellation: true, noiseSuppression: true } });
        if (!vivo) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
        const r = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
        rec.current = r;
        pedacos.current = [];
        r.ondataavailable = (e) => e.data.size && pedacos.current.push(e.data);
        r.onstop = () => {
          const b = new Blob(pedacos.current, { type: r.mimeType || "audio/webm" });
          setBlob(b);
          setUrl(URL.createObjectURL(b));
          setFase("revisao");
          s.getTracks().forEach((t) => t.stop());
        };
        r.start(250);
        setFase("gravando");
        relogio.current = setInterval(() => setSeg((x) => x + 1), 1000);
      } catch {
        setFase("erro");
      }
    })();
    return () => {
      vivo = false;
      if (relogio.current) clearInterval(relogio.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  function parar() {
    if (relogio.current) clearInterval(relogio.current);
    if (rec.current?.state !== "inactive") rec.current?.stop();
  }
  function cancelar() {
    if (relogio.current) clearInterval(relogio.current);
    if (rec.current && rec.current.state !== "inactive") {
      rec.current.onstop = null;
      rec.current.stop();
    }
    stream.current?.getTracks().forEach((t) => t.stop());
    onCancelar();
  }
  async function enviar() {
    if (!blob) return;
    setFase("enviando");
    try {
      await onEnviar(blob);
    } catch {
      setFase("revisao");
    }
  }
  const mm = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`;

  if (fase === "erro")
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-700">
        <Icone nome="alerta" className="h-5 w-5" />
        <span className="flex-1">Não consegui usar o microfone. Libere o microfone pro VittaHub Terapias e Consultas nas permissões do navegador.</span>
        <button type="button" onClick={onCancelar} className="font-semibold">Fechar</button>
      </div>
    );

  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={cancelar} aria-label="Apagar gravação" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-preenche text-rose-600 transition active:scale-90">
        <Icone nome="lixeira" className="h-5 w-5" />
      </button>
      <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full bg-preenche px-4 py-2">
        {fase === "revisao" && url ? (
          <PlayerAudio src={url} meu={false} />
        ) : (
          <>
            <span className={`h-3 w-3 rounded-full bg-rose-500 ${fase === "gravando" ? "animate-pulse" : ""}`} />
            <span className="text-[15px] font-semibold tabular-nums text-carvao-800">{mm}</span>
            <span className="flex-1 truncate text-sm text-carvao-500">{fase === "pedindo" ? "Liberando o microfone…" : "Gravando… toque em ■ pra ouvir antes de enviar"}</span>
          </>
        )}
      </div>
      {fase === "gravando" ? (
        <button type="button" onClick={parar} aria-label="Parar e ouvir" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-carvao-800 text-white transition active:scale-90">
          <Icone nome="parar" className="h-5 w-5" />
        </button>
      ) : (
        <button type="button" onClick={enviar} disabled={fase !== "revisao"} aria-label="Enviar áudio" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-botao text-white transition active:scale-90 disabled:opacity-50">
          {fase === "enviando" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Icone nome="enviar" className="h-5 w-5" />}
        </button>
      )}
    </div>
  );
}
