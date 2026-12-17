"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ListaPotenciais, Potencial } from "@/lib/potenciais";
import { fraseRetomada } from "@/lib/potenciais-frase";
import { avisar } from "@/components/ilha";
import { haQuanto } from "@/lib/datas";
import { pedir } from "@/components/chat/tipos";
import { Avatar } from "@/components/ui";
import { Icone } from "@/components/icones";
import { BotaoIcone, MenuAcoes } from "@/components/formulario";
import { LIMITE } from "@/lib/limites";

type Filtro = "todos" | "semResposta" | "esperando" | "parou" | "agendados" | "fezConsulta" | "semDona" | "minhas" | "quentes" | "fechados" | "tirados";

const LADRILHOS: { f: Filtro; r: string; dica: string }[] = [
  { f: "todos", r: "Clientes", dica: "Todos que procuraram e ainda não fecharam" },
  { f: "semResposta", r: "Ninguém respondeu", dica: "O cliente escreveu e a clínica nunca respondeu" },
  { f: "esperando", r: "Esperando resposta", dica: "O cliente falou por último" },
  { f: "quentes", r: "Quentes", dica: "Falaram nos últimos 7 dias" },
  { f: "parou", r: "Parou", dica: "A clínica falou por último há 2 a 60 dias e nada aconteceu" },
  { f: "fezConsulta", r: "Já fez consulta", dica: "Veio à clínica e ainda não fechou o plano: ofereça o Plano Terapêutico" },
  { f: "agendados", r: "Agendados", dica: "Com atendimento marcado no VittaMed" },
  { f: "semDona", r: "Sem dona", dica: "Ainda na fila: pode pôr na sua carteira" },
  { f: "minhas", r: "Na minha carteira", dica: "Os seus" },
  { f: "fechados", r: "Já fecharam", dica: "Com plano ativo no VittaMed (fora da lista)" },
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
      {/* resumo no jeito dos widgets do iOS: número grande, rótulo curto, o escolhido acende */}
      {/* no celular os números correm de lado numa faixa só (antes eram 10 quadrados enchendo a tela) */}
      <div className="mb-4 grid grid-cols-2 gap-2 max-sm:-mx-4 max-sm:flex max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-1 max-sm:[scrollbar-width:none] sm:grid-cols-5">
        {LADRILHOS.map((l) => (
          <button key={l.f} type="button" title={l.dica} onClick={() => setFiltro(filtro === l.f ? "todos" : l.f)} aria-pressed={filtro === l.f} className={`vc-resumo max-sm:w-[128px] max-sm:shrink-0 ${filtro === l.f ? "sel" : ""}`} data-testid={`ladrilho-${l.f}`}>
            <span className="text-[22px] font-bold leading-none tabular-nums">{n(l.f)}</span>
            <span className="mt-1.5 block truncate text-[12px] font-medium leading-tight opacity-75 max-sm:whitespace-normal">{l.r}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-preenche px-3">
          <Icone nome="busca" className="h-[17px] w-[17px] shrink-0 text-carvao-400" />
          <input value={q} onChange={(e) => setQ(e.target.value.slice(0, LIMITE.busca))} maxLength={LIMITE.busca} placeholder="Buscar nome, VC-0001 ou o que pediu" className="w-full min-w-0 bg-transparent text-[15px] text-carvao-900 outline-none placeholder:text-carvao-400" aria-label="Buscar potencial" />
        </label>
        <BotaoIcone icone="volta" dica="Atualizar a lista" onClick={recarregar} />
        {dados.totais.tirados ? (
          <button type="button" onClick={() => setFiltro(filtro === "tirados" ? "todos" : "tirados")} className={`vc-chip px-2.5 py-1.5 text-[13px] ${filtro === "tirados" ? "sel" : ""}`} title="Os que a equipe tirou da lista">
            Tirados {dados.totais.tirados}
          </button>
        ) : null}
      </div>

      {filtro === "fechados" ? (
        <div className="vc-grupo" style={{ "--fio-esq": "64px" } as React.CSSProperties}>
          {dados.fechados.length === 0 ? <p className="p-6 text-center text-[14px] text-carvao-500">Ninguém com plano ativo ainda.</p> : null}
          {dados.fechados.map((f) => (
            <button key={f.id} type="button" onClick={() => router.push(`/painel/conversas?c=${f.id}`)} className="vc-item w-full text-left">
              <Avatar nome={f.nome} cor="#34c759" tamanho={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-carvao-900">{f.nome} <span className="font-normal text-carvao-400">{f.codigo}</span></span>
                <span className="block truncate text-[13px] text-carvao-600">{f.paciente} · {f.plano}</span>
              </span>
              <Icone nome="seta" className="h-4 w-4 shrink-0 text-carvao-300" />
            </button>
          ))}
        </div>
      ) : lista.length === 0 ? (
        <p className="vc-grupo p-6 text-center text-[14px] text-carvao-500">Nenhum cliente aqui.</p>
      ) : (
        <div className="vc-grupo" style={{ "--fio-esq": "64px" } as React.CSSProperties}>
          {lista.map((p) => (
            <div key={p.id} className="vc-item" data-alerta={p.semResposta ? "" : p.esperando ? "ambar" : undefined} data-testid="potencial">
              {/* a linha inteira abre a conversa (sem frase); o botão Responder abre com a frase pronta */}
              <button type="button" onClick={() => (filtro === "tirados" ? null : abrir(p))} className="flex min-w-0 flex-1 items-center gap-3 text-left" title="Abrir a conversa">
                <span className="relative shrink-0">
                  <Avatar nome={p.nome} cor={p.responsavel ? "#0a9ea8" : "#8e8e93"} tamanho={36} />
                  <span className="absolute -bottom-1 -right-1 text-[12px]" aria-label={p.temperatura}>{TEMP[p.temperatura]}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[15px] font-semibold text-carvao-900">{p.nome}</span>
                    <span className="shrink-0 text-[12px] text-carvao-400">{p.codigo}</span>
                    {p.setor ? <span className="vc-tag shrink-0">{p.setor === "TERAPIAS" ? "Terapias" : "Consultas"}</span> : null}
                    {p.naoLidas ? <span className="shrink-0 rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{p.naoLidas}</span> : null}
                  </span>
                  {p.pediu ? <span className="mt-0.5 block truncate text-[13.5px] text-carvao-700">“{p.pediu}”</span> : null}
                  <span className="mt-0.5 flex min-w-0 flex-wrap gap-x-2 text-[12px] text-carvao-500">
                    <span>{haQuanto(p.ultimaEm)}</span>
                    {p.semResposta ? <span className="font-semibold text-rose-600">ninguém respondeu ainda</span> : p.esperando ? <span className="font-semibold text-amber-700">esperando resposta</span> : p.parou ? <span>parou · vale um repique</span> : null}
                    {p.agendado ? <span>📅 {p.agendado.dia.split("-").reverse().slice(0, 2).join("/")} às {p.agendado.hora} · {p.agendado.nomeTipo}</span> : null}
                    {p.fezConsulta ? <span className="font-semibold text-vitta-700">já fez consulta · ofereça o Plano Terapêutico</span> : null}
                    {p.paciente ? <span className="truncate">👶 {p.paciente}</span> : null}
                    <span>{p.responsavel ? (p.responsavel.id === euId ? "na sua carteira" : p.responsavel.nome) : "sem dona"}</span>
                  </span>
                </span>
              </button>
              {filtro === "tirados" ? (
                <button type="button" onClick={() => tirar(p, false)} className="botao-secundario shrink-0">Voltar pra lista</button>
              ) : (
                <div className="flex shrink-0 items-center gap-0.5">
                  <button type="button" onClick={() => abrir(p, fraseRetomada(p))} className="botao-primario hidden sm:inline-flex" title="Abre a conversa com a frase pronta na caixa; você confere e envia">Responder</button>
                  <BotaoIcone icone="enviar" tom="marca" dica="Responder: abre a conversa com a frase pronta" onClick={() => abrir(p, fraseRetomada(p))} testid="responder-icone" />
                  <MenuAcoes
                    itens={[
                      { rotulo: "Abrir com a frase", icone: "enviar", onClick: () => abrir(p, fraseRetomada(p)) },
                      { rotulo: "Abrir sem a frase", icone: "conversa", onClick: () => abrir(p) },
                      { rotulo: "Copiar a frase", icone: "nota", onClick: () => copiar(p) },
                      { rotulo: "Pôr na minha carteira", icone: "carteira", onClick: () => pegar(p), oculto: !p.semDona },
                      { rotulo: "Não é potencial", icone: "fechar", onClick: () => tirar(p, true), perigo: true },
                    ]}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-[12px] text-carvao-400">Regra fixa, sem IA: entra quem escreveu pra clínica e ainda não tem plano ativo no VittaMed. Nada é enviado sozinho: a frase vai pra caixa de escrever e você toca em enviar.</p>
    </>
  );
}
