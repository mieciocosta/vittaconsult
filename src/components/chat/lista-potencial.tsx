"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "../ui";
import { avisar } from "../ilha";
import { quandoCurto } from "@/lib/datas";
import { fraseRetomada } from "@/lib/potenciais-frase";
import { corDoNome, pedir, ROTULO_SETOR, type Setor } from "./tipos";

type Pot = {
  id: string; codigo: string; nome: string; setor: Setor | null; responsavel: { nome: string } | null; minha: boolean; semDona: boolean;
  ultimaEm: string; pediu: string | null; temperatura: "quente" | "morno" | "frio"; semResposta: boolean; esperando: boolean; parou: boolean;
  agendado: { dia: string; hora: string } | null; fezConsulta: boolean; paciente: string | null; naoLidas: number;
};

/**
 * 🎯 A aba Clientes em Potencial DENTRO da lista de conversas, igual à do VittaHub (16/12, o dono:
 * "lembra que eu disse que é pra ficar igual ao VittaHub?"): Central de Leads · Clientes em
 * Potencial · Minha Carteira lado a lado. Mesma régua da tela /painel/potenciais (lib/potenciais):
 * do mais novo ao mais antigo, quem ninguém respondeu primeiro. Tocar abre a conversa já com a
 * frase pronta na caixa; nada sai sozinho.
 */
export default function ListaPotencial({ onTotal }: { onTotal?: (n: number) => void }) {
  const router = useRouter();
  const [itens, setItens] = useState<Pot[] | null>(null);
  const carregar = useCallback(async () => {
    try {
      const r = await pedir<{ itens: Pot[] }>("/api/potenciais");
      setItens(r.itens);
      onTotal?.(r.itens.length);
    } catch (e) {
      avisar((e as Error).message, { erro: true });
      setItens([]);
    }
  }, [onTotal]);
  useEffect(() => {
    const t = setTimeout(carregar, 0);
    const i = setInterval(() => document.visibilityState === "visible" && carregar(), 120000);
    return () => { clearTimeout(t); clearInterval(i); };
  }, [carregar]);

  const abrir = (p: Pot) => {
    sessionStorage.setItem(`vc_rascunho_${p.id}`, fraseRetomada({ nome: p.nome, setor: p.setor, fezConsulta: p.fezConsulta, agendado: p.agendado, paciente: p.paciente, semResposta: p.semResposta }));
    router.push(`/painel/conversas?c=${p.id}`);
  };

  if (!itens) return <p className="px-3 py-10 text-center text-sm text-carvao-400">Procurando quem pode fechar…</p>;
  if (!itens.length)
    return (
      <div className="px-6 py-14 text-center">
        <p className="text-[15px] font-semibold text-carvao-700">Nenhum cliente em potencial agora</p>
        <p className="mt-1 text-sm text-carvao-500">Quem escrever pra clínica e ainda não fechou aparece aqui.</p>
      </div>
    );
  const semResp = itens.filter((p) => p.semResposta).length;
  return (
    <div data-testid="lista-potencial">
      <p className="vc-pot-faixa">📬 <b>{itens.length}</b> {itens.length === 1 ? "cliente esperando" : "clientes esperando"} a sua mensagem{semResp ? <> · <b className="text-rose-600">🆘 {semResp} sem resposta</b></> : null}</p>
      {itens.map((p) => (
        <button key={p.id} type="button" onClick={() => abrir(p)} className="vc-linha vc-linha-vh flex w-full items-start gap-3 px-3.5 py-3 text-left" data-alerta={p.semResposta ? "1" : undefined}>
          <span className="relative">
            <Avatar nome={p.nome} cor={corDoNome(p.nome)} tamanho={46} />
            {p.temperatura === "quente" ? <span className="absolute -bottom-0.5 -right-0.5 text-[14px]" aria-label="Quente">🔥</span> : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className={`min-w-0 flex-1 truncate text-[15.5px] text-carvao-900 ${p.naoLidas ? "font-extrabold" : "font-bold"}`}>{p.nome}</span>
              <span className="shrink-0 text-[12px] text-carvao-400">{quandoCurto(p.ultimaEm)}</span>
            </span>
            {p.pediu ? <span className="mt-0.5 line-clamp-1 block text-[13.5px] text-carvao-600">“{p.pediu}”</span> : null}
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
              {p.semResposta ? <span className="font-bold text-rose-600">🆘 ninguém respondeu</span> : p.esperando ? <span className="font-bold text-amber-700">⏳ esperando resposta</span> : p.parou ? <span className="font-semibold text-carvao-500">🧊 parou de responder</span> : null}
              {p.agendado ? <span className="font-semibold text-vitta-700">📅 agendado</span> : p.fezConsulta ? <span className="font-semibold text-vitta-700">🩺 já fez consulta</span> : null}
              {p.setor ? <span className="vc-tag">{ROTULO_SETOR[p.setor]}</span> : null}
              <span className="text-carvao-400">{p.minha ? "sua carteira" : p.responsavel ? p.responsavel.nome.split(" ")[0] : "sem dona"} · {p.codigo}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
