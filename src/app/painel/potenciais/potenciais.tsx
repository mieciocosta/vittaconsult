"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ListaPotenciais, Potencial } from "@/lib/potenciais";
import { fraseRetomada } from "@/lib/potenciais-frase";
import { avisar } from "@/components/ilha";
import { haQuanto } from "@/lib/datas";
import { pedir } from "@/components/chat/tipos";

type Filtro = "todos" | "semResposta" | "esperando" | "parou" | "agendados" | "fezConsulta" | "semDona" | "minhas" | "quentes" | "fechados" | "tirados";

const LADRILHOS: { f: Filtro; r: string; dica: string }[] = [
  { f: "todos", r: "Clientes", dica: "Todos que procuraram e ainda não fecharam" },
  { f: "semResposta", r: "🆘 Ninguém respondeu", dica: "O cliente escreveu e a clínica nunca respondeu" },
  { f: "esperando", r: "⏳ Esperando resposta", dica: "O cliente falou por último" },
  { f: "quentes", r: "🔥 Quentes", dica: "Falaram nos últimos 7 dias" },
  { f: "parou", r: "🧊 Parou", dica: "A clínica falou por último há 2 a 60 dias e nada aconteceu" },
  { f: "fezConsulta", r: "🩺 Já fez consulta", dica: "Veio à clínica e ainda não fechou o plano: ofereça o Plano Terapêutico" },
  { f: "agendados", r: "📅 Agendados", dica: "Com atendimento marcado no VittaMed" },
  { f: "semDona", r: "📥 Sem dona", dica: "Ainda na fila: pode pôr na sua carteira" },
  { f: "minhas", r: "💼 Na minha carteira", dica: "Os seus" },
  { f: "fechados", r: "✅ Já fecharam", dica: "Com plano ativo no VittaMed (fora da lista)" },
];

const TEMP: Record<Potencial["temperatura"], string> = { quente: "🔥", morno: "🌤️", frio: "❄️" };

export default function Potenciais({ inicial, euId }: { inicial: ListaPotenciais; euId: string }) {
  const [dados, setDados] = useState(inicial);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [q, setQ] = useState("");
  const router = useRouter();
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const recarregar = useCallback(async () => {
    try {
      const d = await pedir<ListaPotenciais>("/api/potenciais?tirados=1");
      if (vivo.current) setDados(d);
    } catch {}
  }, []);
  // relê a cada 2 min com a aba à vista (lead novo entra sozinho)
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") recarregar();
    }, 120000);
    return () => clearInterval(t);
  }, [recarregar]);

  const lista = useMemo(() => {
    const base = filtro === "tirados" ? dados.tirados : dados.itens;
    const t = q.trim().toLowerCase();
    return base.filter((p) => {
      if (filtro === "semResposta" && !p.semResposta) return false;
      if (filtro === "esperando" && !(p.esperando && !p.semResposta)) return false;
      if (filtro === "quentes" && p.temperatura !== "quente") return false;
      if (filtro === "parou" && !p.parou) return false;
      if (filtro === "fezConsulta" && !p.fezConsulta) return false;
      if (filtro === "agendados" && !p.agendado) return false;
      if (filtro === "semDona" && !p.semDona) return false;
      if (filtro === "minhas" && !p.minha) return false;
      if (!t) return true;
      return `${p.nome} ${p.codigo} ${p.paciente ?? ""} ${p.pediu ?? ""}`.toLowerCase().includes(t);
    });
  }, [dados, filtro, q]);

  const abrir = (p: Potencial, frase?: string) => {
    if (frase) sessionStorage.setItem(`vc_rascunho_${p.id}`, frase);
    router.push(`/painel/conversas?c=${p.id}`);
  };
  const pegar = async (p: Potencial) => {
    try {
      await pedir(`/api/conversas/${p.id}`, { method: "PATCH", body: JSON.stringify({ acao: "assumir" }) });
      avisar(`${p.nome} agora está na sua carteira`);
      recarregar();
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  };
  const tirar = async (p: Potencial, fora: boolean) => {
    try {
      await pedir(`/api/conversas/${p.id}`, { method: "PATCH", body: JSON.stringify({ acao: "potencial", fora }) });
      avisar(fora ? `${p.nome} saiu da lista` : `${p.nome} voltou pra lista`, fora ? { desfazer: () => tirar(p, false) } : undefined);
      recarregar();
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  };
  const copiar = (p: Potencial) => navigator.clipboard?.writeText(fraseRetomada(p)).then(() => avisar("Frase copiada")).catch(() => {});

  const n = (f: Filtro) => (f === "todos" ? dados.totais.todos : f === "tirados" ? dados.totais.tirados : dados.totais[f]);

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {LADRILHOS.map((l) => (
          <button key={l.f} type="button" title={l.dica} onClick={() => setFiltro(filtro === l.f ? "todos" : l.f)} aria-pressed={filtro === l.f} className={`cartao flex flex-col items-start px-3 py-2.5 text-left transition active:scale-[0.98] ${filtro === l.f ? "ring-2 ring-vitta-500" : ""}`} data-testid={`ladrilho-${l.f}`}>
            <span className="text-[22px] font-bold leading-none tabular-nums text-carvao-900">{n(l.f)}</span>
            <span className="mt-1 text-[12px] font-semibold text-carvao-600">{l.r}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, VC-0001, paciente ou o que pediu…" className="campo min-w-[240px] flex-1" aria-label="Buscar potencial" />
        <button type="button" onClick={recarregar} className="botao-secundario">↻ Atualizar</button>
        {dados.totais.tirados ? (
          <button type="button" onClick={() => setFiltro(filtro === "tirados" ? "todos" : "tirados")} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${filtro === "tirados" ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>
            🚫 Tirados ({dados.totais.tirados})
          </button>
        ) : null}
      </div>

      {filtro === "fechados" ? (
        <ul className="grid gap-2">
          {dados.fechados.length === 0 ? <li className="cartao p-6 text-center text-[14px] text-carvao-500">Ninguém com plano ativo ainda.</li> : null}
          {dados.fechados.map((f) => (
            <li key={f.id} className="cartao flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-carvao-900">{f.nome} <span className="font-normal text-carvao-400">{f.codigo}</span></p>
                <p className="text-[13px] text-carvao-600">✅ {f.paciente} · {f.plano}</p>
              </div>
              <button type="button" onClick={() => router.push(`/painel/conversas?c=${f.id}`)} className="botao-secundario text-[13px]">💬 Abrir conversa</button>
            </li>
          ))}
        </ul>
      ) : lista.length === 0 ? (
        <p className="cartao p-6 text-center text-[14px] text-carvao-500">Nenhum cliente aqui.</p>
      ) : (
        <ul className="grid gap-2">
          {lista.map((p) => (
            <li key={p.id} className={`cartao flex flex-wrap items-start gap-3 px-4 py-3 ${p.semResposta ? "border-l-4 border-rose-500" : p.esperando ? "border-l-4 border-amber-500" : ""}`} data-testid="potencial">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-[15px] font-semibold text-carvao-900">
                  <span>{TEMP[p.temperatura]} {p.nome}</span>
                  <span className="text-[12px] font-normal text-carvao-400">{p.codigo}</span>
                  {p.setor ? <span className="rounded-full bg-preenche px-2 py-0.5 text-[11px] font-semibold text-carvao-600">{p.setor === "TERAPIAS" ? "🧩 Terapias" : "🩺 Consultas"}</span> : null}
                  {p.naoLidas ? <span className="rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{p.naoLidas}</span> : null}
                </p>
                {p.pediu ? <p className="mt-0.5 line-clamp-2 text-[13px] text-carvao-700">💬 “{p.pediu}”</p> : null}
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-carvao-500">
                  <span>{haQuanto(p.ultimaEm)}{p.ultimaDirecao === "ENTRADA" ? " · o cliente falou por último" : p.ultimaDirecao === "SAIDA" ? " · a clínica falou por último" : ""}</span>
                  {p.semResposta ? <span className="font-semibold text-rose-600">🆘 ninguém respondeu ainda</span> : p.esperando ? <span className="font-semibold text-amber-700">⏳ esperando resposta</span> : null}
                  {p.parou ? <span>🧊 parou, vale um repique</span> : null}
                  {p.agendado ? <span>📅 {p.agendado.dia.split("-").reverse().slice(0, 2).join("/")} às {p.agendado.hora} · {p.agendado.nomeTipo}</span> : null}
                  {p.fezConsulta ? <span className="font-semibold text-vitta-700">🩺 já fez consulta · ofereça o Plano Terapêutico</span> : null}
                  {p.paciente ? <span>👶 {p.paciente}</span> : null}
                  {p.responsavel ? <span>👤 {p.responsavel.id === euId ? "na minha carteira" : p.responsavel.nome}</span> : <span>📥 sem dona</span>}
                  {p.resolvida ? <span>✅ resolvida</span> : null}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {filtro === "tirados" ? (
                  <button type="button" onClick={() => tirar(p, false)} className="botao-secundario text-[13px]">↩ Voltar pra lista</button>
                ) : (
                  <>
                    <button type="button" onClick={() => abrir(p)} className="botao-secundario text-[13px]">👀 Abrir</button>
                    <button type="button" onClick={() => abrir(p, fraseRetomada(p))} className="botao-primario text-[13px]" title="Abre a conversa com a frase pronta na caixa; você confere e envia">✍️ Abrir com a frase</button>
                    <button type="button" onClick={() => copiar(p)} className="rounded-full px-2.5 py-1.5 text-[13px] text-carvao-600 hover:bg-preenche" title="Copiar a frase de retomada">📋</button>
                    {p.semDona ? <button type="button" onClick={() => pegar(p)} className="rounded-full bg-vitta-50 px-3 py-1.5 text-[13px] font-semibold text-vitta-700 ring-1 ring-inset ring-vitta-200">📥 Pôr na minha carteira</button> : null}
                    <button type="button" onClick={() => tirar(p, true)} className="rounded-full px-2.5 py-1.5 text-[13px] text-carvao-500 hover:bg-preenche" title="Não é potencial: sai da lista">🚫</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-[12px] text-carvao-400">Regra fixa, sem IA: entra quem escreveu pra clínica e ainda não tem plano ativo no VittaMed. Nada é enviado sozinho: a frase vai pra caixa de escrever e você toca em enviar.</p>
    </>
  );
}
