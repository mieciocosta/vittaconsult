"use client";

import { useState } from "react";
import type { Familia, PacienteDaConversa } from "./tipos";
import { rotuloData } from "@/lib/datas";

/**
 * A faixa da familia no alto da conversa: o que a ponte com o VittaMed sabe do
 * paciente por tras deste telefone (nome, idade, profissional, proximo
 * atendimento, sessao do plano, faltas) e o link da ficha de la. So leitura:
 * marcar, atender e evoluir e no VittaMed. Nada clinico aparece aqui.
 */
export default function FaixaFamilia({ familia }: { familia: Familia }) {
  // no celular a faixa nasce fechada (só o nome do paciente), senão a conversa some da tela
  const [aberta, setAberta] = useState(() => typeof window === "undefined" || !window.matchMedia("(max-width: 1023px)").matches);
  const ps = familia.pacientes;
  const alerta = ps.some((p) => p.faltasRecentes > 0 || p.plano?.acabando);
  return (
    <div className={`mx-3 mt-2 rounded-2xl px-3.5 py-2.5 text-[13px] ring-1 ring-inset ${alerta ? "bg-amber-500/10 text-amber-900 ring-amber-500/30" : "bg-superficie text-carvao-800 ring-separador"}`} data-testid="faixa-familia">
      <button type="button" onClick={() => setAberta((a) => !a)} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="font-semibold">
          🩺 {ps.length === 1 ? `Paciente: ${ps[0].nome}` : `${ps.length} pacientes neste telefone`}
          {ps.length === 1 && ps[0].idade ? <span className="font-normal opacity-70"> · {ps[0].idade}</span> : null}
        </span>
        <span className="text-[12px] opacity-70">{aberta ? "▴" : "▾"}</span>
      </button>
      {aberta ? (
        <div className="mt-2 grid gap-2">
          {ps.map((p) => (
            <Paciente key={p.id} p={p} so={ps.length === 1} />
          ))}
          <p className="text-[11px] opacity-60">Do VittaMed, só leitura. Marcar, atender e evoluir continuam lá.</p>
        </div>
      ) : null}
    </div>
  );
}

const PRESENCA: Record<string, string> = { presente: "✅ veio", falta: "❌ faltou", cancelado: "cancelado" };

function Paciente({ p, so }: { p: PacienteDaConversa; so: boolean }) {
  return (
    <div className="rounded-xl bg-fundo/70 px-3 py-2">
      {!so ? (
        <p className="font-semibold">
          {p.nome}
          {p.idade ? <span className="font-normal opacity-70"> · {p.idade}</span> : null}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {p.responsavel ? <span>👤 {p.responsavel}</span> : null}
        {p.profissional ? <span>🧑‍⚕️ {p.profissional}</span> : null}
        {p.classificacao ? <span className="opacity-70">{p.classificacao}</span> : null}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {p.proximo ? (
          <span>
            📅 Próximo: <b>{rotuloData(p.proximo.dia)} às {p.proximo.hora}</b> · {p.proximo.nomeTipo}
            {p.proximo.profissional ? ` com ${p.proximo.profissional}` : ""}
            {p.proximo.status === "confirmado" ? " · confirmado" : ""}
          </span>
        ) : (
          <span className="opacity-80">📅 Sem atendimento marcado</span>
        )}
        {p.plano ? (
          <span className={p.plano.acabando ? "font-semibold" : ""}>
            🧩 {p.plano.titulo}: sessão {p.plano.feitas}
            {p.plano.total ? ` de ${p.plano.total}` : ""}
            {p.plano.restantes != null ? ` · faltam ${p.plano.restantes}` : ""}
            {p.plano.acabando ? " · acabando, hora de renovar" : ""}
          </span>
        ) : null}
        {p.ultimo ? (
          <span className="opacity-80">
            Último: {rotuloData(p.ultimo.dia)} · {p.ultimo.nomeTipo}
            {p.ultimo.presenca ? ` · ${PRESENCA[p.ultimo.presenca] ?? p.ultimo.presenca}` : ""}
          </span>
        ) : null}
        {p.faltasRecentes > 0 ? <span className="font-semibold">⚠️ {p.faltasRecentes} falta{p.faltasRecentes > 1 ? "s" : ""} nos últimos 60 dias</span> : null}
        {p.link ? (
          <a href={p.link} target="_blank" rel="noreferrer" className="font-semibold text-vitta-600 underline-offset-2 hover:underline">
            Ficha no VittaMed ↗
          </a>
        ) : null}
      </div>
    </div>
  );
}
