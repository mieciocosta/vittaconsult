"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { DiaDaPessoa, Passo } from "@/lib/auditoria-rica";
import { pedir } from "@/components/chat/tipos";
import { Avatar } from "@/components/ui";
import { hora, haQuanto, rotuloData } from "@/lib/datas";

type Pessoa = { id: string; nome: string; papel: string; cor: string; ativo: boolean; passos: number; conversas: number; mensagens: number; midias: number; ultimo: { quando: string; acao: string; aparelho: string | null } | null };
type Filtro = "tudo" | "fez" | "viu" | "alerta";
const PAPEL: Record<string, string> = { MASTER: "Direção", GESTAO: "Gestão", SUPERVISAO: "Supervisão", ATENDENTE: "Atendimento" };
const somaDias = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const dur = (s: number | null) => (s == null ? "" : s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

export default function Auditoria({ diaInicial, panoramaInicial }: { diaInicial: string; panoramaInicial: Pessoa[] }) {
  const [dia, setDia] = useState(diaInicial);
  const [panorama, setPanorama] = useState<Pessoa[]>(panoramaInicial);
  const [pessoaId, setPessoaId] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<DiaDaPessoa | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("tudo");

  const carregar = useCallback(async (d: string, p: string | null) => {
    setCarregando(true);
    try {
      const pan = await pedir<{ pessoas: Pessoa[] }>(`/api/auditoria?dia=${d}`);
      setPanorama(pan.pessoas);
      setDetalhe(p ? await pedir<DiaDaPessoa>(`/api/auditoria?dia=${d}&usuario=${p}`) : null);
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    if (dia === diaInicial && !pessoaId) return;
    const t = setTimeout(() => carregar(dia, pessoaId), 0);
    return () => clearTimeout(t);
  }, [dia, pessoaId, diaInicial, carregar]);

  const passos = useMemo(() => (detalhe?.passos ?? []).filter((p) => (filtro === "tudo" ? true : filtro === "alerta" ? p.tipo === "alerta" : p.tipo === filtro || (filtro === "fez" && p.tipo === "alerta"))), [detalhe, filtro]);
  const r = detalhe?.resumo;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setDia(somaDias(dia, -1))} className="botao-secundario" aria-label="Dia anterior">‹</button>
        <input type="date" value={dia} max={diaInicial} onChange={(e) => e.target.value && setDia(e.target.value)} className="campo w-auto" aria-label="Dia" />
        <button type="button" onClick={() => setDia(somaDias(dia, 1))} disabled={dia >= diaInicial} className="botao-secundario disabled:opacity-40" aria-label="Dia seguinte">›</button>
        <span className="text-[14px] font-semibold text-carvao-700">{rotuloData(dia)}</span>
        {dia !== diaInicial ? <button type="button" onClick={() => setDia(diaInicial)} className="rounded-full bg-preenche px-3 py-1.5 text-[13px] font-semibold text-carvao-700">Hoje</button> : null}
        {carregando ? <span className="text-[12px] text-carvao-400">carregando…</span> : null}
      </div>

      {/* panorama: uma linha por pessoa */}
      <ul className="mb-5 grid gap-1.5 sm:grid-cols-2">
        {panorama.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => { setPessoaId(pessoaId === p.id ? null : p.id); setFiltro("tudo"); }} aria-pressed={pessoaId === p.id} className={`cartao flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition active:scale-[0.99] ${pessoaId === p.id ? "ring-2 ring-vitta-500" : ""} ${!p.ativo ? "opacity-60" : ""}`} data-testid="auditoria-pessoa">
              <Avatar nome={p.nome} cor={p.cor} tamanho={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-carvao-900">{p.nome} <span className="text-[12px] font-normal text-carvao-400">{PAPEL[p.papel] ?? p.papel}{!p.ativo ? " · desligado" : ""}</span></span>
                <span className="block text-[12px] text-carvao-500">
                  {p.passos ? `${p.passos} passos · ${p.conversas} conversas · ${p.mensagens} msgs · ${p.midias} mídias` : "sem atividade neste dia"}
                  {p.ultimo ? ` · último: ${p.ultimo.acao} ${haQuanto(p.ultimo.quando)}${p.ultimo.aparelho ? ` (${p.ultimo.aparelho})` : ""}` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {detalhe && r ? (
        <section className="cartao p-4" data-testid="auditoria-dia">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold text-carvao-900">{detalhe.pessoa.nome} · {rotuloData(detalhe.dia)}</h2>
            <div className="flex gap-1">
              {([["tudo", "Tudo"], ["fez", "Só o que fez"], ["viu", "Só o que viu"], ["alerta", "⚠️ Alertas"]] as [Filtro, string][]).map(([f, t]) => (
                <button key={f} type="button" onClick={() => setFiltro(f)} className={`rounded-full px-3 py-1 text-[12px] font-semibold ${filtro === f ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>{t}</button>
              ))}
            </div>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {[["Primeiro passo", r.primeiro ?? "—"], ["Último passo", r.ultimo ?? "—"], ["Conversas abertas", r.conversasAbertas], ["Mensagens enviadas", r.mensagens], ["Mídias abertas", r.midias], ["Pesquisas", r.buscas], ["Fichas no VittaMed", r.fichas], ["Horas com atividade", r.horasAtivas], ["Internets", r.internets], ["Aparelhos", r.aparelhos.join(", ") || "—"]].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl bg-preenche px-3 py-2">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-carvao-400">{k}</span>
                <span className="block truncate text-[16px] font-bold text-carvao-900">{v}</span>
              </div>
            ))}
          </div>
          {r.conversasDeColega ? <p className="mb-2 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] font-semibold text-rose-700">⚠️ {r.conversasDeColega} passo{r.conversasDeColega > 1 ? "s" : ""} em conversa de colega (não era dela, nem da fila, nem do setor)</p> : null}
          {r.varredura ? <p className="mb-2 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] font-semibold text-rose-700">🚨 Varredura: 40 ou mais conversas diferentes abertas em 10 minutos</p> : null}
          {passos.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-carvao-500">Nada aqui.</p>
          ) : (
            <ol className="grid gap-1.5">
              {passos.map((p) => (
                <PassoLinha key={p.id} p={p} />
              ))}
            </ol>
          )}
        </section>
      ) : (
        <p className="text-[13px] text-carvao-400">Toque numa pessoa pra ver o dia dela, passo a passo.</p>
      )}
    </>
  );
}

function PassoLinha({ p }: { p: Passo }) {
  const [verMidia, setVerMidia] = useState(false);
  const cor = p.tipo === "alerta" ? "border-rose-500 bg-rose-500/5" : p.tipo === "fez" ? "border-vitta-500" : "border-separador";
  return (
    <li className={`rounded-xl border-l-4 bg-superficie px-3 py-2 ${cor}`} data-testid={`passo-${p.tipo}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="w-12 shrink-0 font-mono text-[13px] font-semibold text-carvao-700">{hora(p.quando)}</span>
        <span className="min-w-0 flex-1 text-[14px] text-carvao-900">{p.resumo}</span>
        {p.ateProximoS != null ? <span className="text-[11px] text-carvao-400" title="tempo até o passo seguinte">→ {dur(p.ateProximoS)}</span> : null}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 pl-[60px] text-[11px] text-carvao-500">
        {p.conversa ? (
          <>
            <span>{p.conversa.setor === "TERAPIAS" ? "🧩 Terapias" : p.conversa.setor === "CONSULTAS" ? "🩺 Consultas" : "sem setor"}</span>
            <span>{p.conversa.ligacao === "dona" ? "💼 na carteira dela" : p.conversa.ligacao === "fila" ? "📥 lead da fila" : p.conversa.ligacao === "setor" ? "👥 do setor dela" : p.conversa.ligacao === "gestao" ? "👑 gestão" : `⚠️ de ${p.conversa.dona}`}</span>
            <Link href={`/painel/conversas?c=${p.conversa.id}`} className="font-semibold text-vitta-600">abrir conversa ›</Link>
          </>
        ) : null}
        {p.internet ? <span title={p.ip ?? ""}>{p.internet === "clinica" ? "🏥 internet da clínica" : "🌍 fora da clínica"}</span> : null}
        {p.aparelho ? <span>📱 {p.aparelho}</span> : null}
        {p.midia ? <button type="button" onClick={() => setVerMidia((v) => !v)} className="font-semibold text-vitta-600">{verMidia ? "esconder" : "ver o que abriu ›"}</button> : null}
      </div>
      {verMidia && p.midia ? (
        <div className="mt-2 pl-[60px]" data-testid="midia-vista">
          {p.midia.mime.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/midia/${p.midia.id}`} alt="" className="max-h-64 rounded-xl bg-preenche object-contain" />
          ) : p.midia.mime.startsWith("audio/") ? (
            <audio controls src={`/api/midia/${p.midia.id}?como=mp3`} className="w-full max-w-md" />
          ) : p.midia.mime.startsWith("video/") ? (
            <video controls src={`/api/midia/${p.midia.id}`} className="max-h-64 rounded-xl" />
          ) : (
            <a href={`/api/midia/${p.midia.id}?baixar=1`} className="botao-secundario text-[13px]">Baixar o documento</a>
          )}
        </div>
      ) : null}
    </li>
  );
}
