"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { rotuloData } from "@/lib/datas";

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
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por paciente, responsável, profissional ou bairro…" className="campo min-w-[240px] flex-1" aria-label="Buscar paciente" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {chips.map(([f, r]) => (
          <button key={f} type="button" onClick={() => setFiltro(f)} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition active:scale-95 ${filtro === f ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>
            {r} <span className="opacity-70">{contagens[f]}</span>
          </button>
        ))}
      </div>
      {visiveis.length === 0 ? (
        <p className="cartao p-6 text-center text-[14px] text-carvao-500">Nenhum paciente aqui.</p>
      ) : (
        <ul className="grid gap-2">
          {visiveis.map((p) => (
            <li key={p.id} className={`cartao flex flex-wrap items-center gap-3 px-4 py-3 ${p.plano?.acabando || p.faltas > 0 ? "border-l-4 border-amber-500" : ""}`} data-testid="paciente">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-carvao-900">
                  {p.nome}
                  {p.idade ? <span className="font-normal text-carvao-500"> · {p.idade}</span> : null}
                </p>
                <p className="truncate text-[13px] text-carvao-500">
                  {[p.responsavel ? `👤 ${p.responsavel}` : null, p.profissional ? `🧑‍⚕️ ${p.profissional}` : null, p.bairro, p.classificacao].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-carvao-700">
                  {p.proximo ? (
                    <span>
                      📅 {rotuloData(p.proximo.dia)} às {p.proximo.hora} · {p.proximo.nomeTipo}
                    </span>
                  ) : (
                    <span className="text-carvao-400">📅 sem atendimento marcado</span>
                  )}
                  {p.plano ? (
                    <span className={p.plano.acabando ? "font-semibold text-amber-700" : ""}>
                      🧩 sessão {p.plano.feitas}
                      {p.plano.total ? `/${p.plano.total}` : ""}
                      {p.plano.acabando ? " · acabando" : ""}
                    </span>
                  ) : null}
                  {p.faltas > 0 ? <span className="font-semibold text-amber-700">⚠️ {p.faltas} falta{p.faltas > 1 ? "s" : ""}</span> : null}
                </p>
              </div>
              {/* no celular os botões descem pra linha de baixo (senão a página estourava pra 540 px) */}
              <div className="vc-acoes basis-full sm:basis-auto sm:shrink-0">
                {p.link ? (
                  <a href={p.link} target="_blank" rel="noreferrer" className="botao-secundario text-[13px]">
                    Ficha ↗
                  </a>
                ) : null}
                {p.conversaId ? (
                  <Link href={`/painel/conversas?c=${p.conversaId}`} className="botao-primario text-[13px]">
                    💬 Abrir conversa
                  </Link>
                ) : (
                  <span className="rounded-full bg-preenche px-3 py-1.5 text-[12px] text-carvao-500">sem conversa</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
