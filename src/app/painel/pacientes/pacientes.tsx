"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { rotuloData } from "@/lib/datas";
import { Avatar } from "@/components/ui";
import { Icone } from "@/components/icones";
import { BotaoIcone } from "@/components/formulario";
import { LIMITE } from "@/lib/limites";

export type PacienteLista = {
  id: string;
  nome: string;
  idade: string | null;
  responsavel: string | null;
  profissional: string | null;
  classificacao: string | null;
  bairro: string | null;
  proximo: { dia: string; hora: string; nomeTipo: string } | null;
  plano: { titulo: string; feitas: number; total: number | null; restantes: number | null; acabando: boolean } | null;
  faltas: number;
  conversaId: string | null;
  link: string | null;
};

type Filtro = "todos" | "hoje" | "semana" | "acabando" | "faltas" | "sem_conversa";

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function Pacientes({ lista, hoje }: { lista: PacienteLista[]; hoje: string }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const semana = new Date(new Date(`${hoje}T12:00:00Z`).getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const contagens = useMemo(
    () => ({
      todos: lista.length,
      hoje: lista.filter((p) => p.proximo?.dia === hoje).length,
      semana: lista.filter((p) => p.proximo && p.proximo.dia >= hoje && p.proximo.dia <= semana).length,
      acabando: lista.filter((p) => p.plano?.acabando).length,
      faltas: lista.filter((p) => p.faltas > 0).length,
      sem_conversa: lista.filter((p) => !p.conversaId).length,
    }),
    [lista, hoje, semana],
  );

  const visiveis = useMemo(() => {
    const t = semAcento(q.trim());
    return lista.filter((p) => {
      if (filtro === "hoje" && p.proximo?.dia !== hoje) return false;
      if (filtro === "semana" && !(p.proximo && p.proximo.dia >= hoje && p.proximo.dia <= semana)) return false;
      if (filtro === "acabando" && !p.plano?.acabando) return false;
      if (filtro === "faltas" && !(p.faltas > 0)) return false;
      if (filtro === "sem_conversa" && p.conversaId) return false;
      if (!t) return true;
      return semAcento(`${p.nome} ${p.responsavel ?? ""} ${p.profissional ?? ""} ${p.bairro ?? ""}`).includes(t);
    });
  }, [lista, q, filtro, hoje, semana]);

  const chips: [Filtro, string][] = [
    ["todos", "Todos"],
    ["hoje", "Atende hoje"],
    ["semana", "Esta semana"],
    ["acabando", "Plano acabando"],
    ["faltas", "Com faltas"],
    ["sem_conversa", "Sem conversa aqui"],
  ];

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-preenche px-3">
          <Icone nome="busca" className="h-[17px] w-[17px] shrink-0 text-carvao-400" />
          <input value={q} onChange={(e) => setQ(e.target.value.slice(0, LIMITE.busca))} maxLength={LIMITE.busca} placeholder="Paciente, responsável, profissional ou bairro" className="w-full min-w-0 bg-transparent text-[15px] text-carvao-900 outline-none placeholder:text-carvao-400" aria-label="Buscar paciente" />
        </label>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {chips.map(([f, r]) => (
          <button key={f} type="button" onClick={() => setFiltro(f)} className={`vc-chip px-2.5 py-1.5 text-[13px] ${filtro === f ? "sel" : ""}`}>
            {r} <span className="opacity-60">{contagens[f]}</span>
          </button>
        ))}
      </div>
      {visiveis.length === 0 ? (
        <p className="vc-grupo p-6 text-center text-[14px] text-carvao-500">Nenhum paciente aqui.</p>
      ) : (
        <div className="vc-grupo" style={{ "--fio-esq": "64px" } as React.CSSProperties}>
          {visiveis.map((p) => {
            const corpo = (
              <>
                <Avatar nome={p.nome} cor={p.plano?.acabando || p.faltas > 0 ? "#f59e0b" : "#0a9ea8"} tamanho={36} />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className="truncate text-[15px] font-semibold text-carvao-900">{p.nome}</span>
                    {p.idade ? <span className="shrink-0 text-[13px] text-carvao-500">{p.idade}</span> : null}
                  </span>
                  <span className="block truncate text-[13px] text-carvao-500">{[p.responsavel, p.profissional, p.bairro, p.classificacao].filter(Boolean).join(" · ")}</span>
                  <span className="mt-0.5 flex min-w-0 flex-wrap gap-x-2.5 text-[12.5px] text-carvao-700">
                    {p.proximo ? <span>📅 {rotuloData(p.proximo.dia)} às {p.proximo.hora} · {p.proximo.nomeTipo}</span> : <span className="text-carvao-400">sem atendimento marcado</span>}
                    {p.plano ? <span className={p.plano.acabando ? "font-semibold text-amber-700" : ""}>sessão {p.plano.feitas}{p.plano.total ? `/${p.plano.total}` : ""}{p.plano.acabando ? " · acabando" : ""}</span> : null}
                    {p.faltas > 0 ? <span className="font-semibold text-amber-700">{p.faltas} falta{p.faltas > 1 ? "s" : ""}</span> : null}
                    {!p.conversaId ? <span className="vc-tag">sem conversa</span> : null}
                  </span>
                </span>
              </>
            );
            return (
              <div key={p.id} className="vc-item" data-alerta={p.plano?.acabando || p.faltas > 0 ? "ambar" : undefined} data-testid="paciente">
                {/* a linha inteira abre a conversa da família; a ficha do VittaMed fica no ícone */}
                {p.conversaId ? (
                  <Link href={`/painel/conversas?c=${p.conversaId}`} className="flex min-w-0 flex-1 items-center gap-3" title="Abrir conversa" aria-label={`Abrir conversa de ${p.nome}`}>{corpo}</Link>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3">{corpo}</div>
                )}
                <div className="flex shrink-0 items-center">
                  {p.link ? <BotaoIcone icone="arquivo" dica="Ficha no VittaMed (abre já logada)" href={p.link} testid="ficha" /> : null}
                  {p.conversaId ? <Link href={`/painel/conversas?c=${p.conversaId}`} className="vc-ico marca" title="Abrir conversa" aria-label="Abrir conversa"><Icone nome="conversa" className="h-[18px] w-[18px]" /></Link> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
