"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icone } from "../icones";
import { LIMITE } from "@/lib/limites";
import { Avatar } from "../ui";
import { avisar } from "../ilha";
import ConversaAberta from "./conversa";
import { quandoCurto } from "@/lib/datas";
import { acordarSom, escolherTom, ligarSom, ouvirTom, somLigado, tocarChegada, tomEscolhido, TONS, type Tom } from "@/lib/som";

const ouvintesSom = new Set<() => void>();
const assinarSom = (f: () => void) => { ouvintesSom.add(f); return () => { ouvintesSom.delete(f); }; };
const avisarSom = () => ouvintesSom.forEach((f) => f());
const LARGURA_PADRAO = 460;
const LARGURA_MIN = 300;
const LARGURA_MAX = 640;
const ouvintesLargura = new Set<() => void>();
const assinarLargura = (f: () => void) => { ouvintesLargura.add(f); return () => { ouvintesLargura.delete(f); }; };
const lerLargura = () => { const v = Number(localStorage.getItem("vc_lista_w")); return v >= LARGURA_MIN && v <= LARGURA_MAX ? v : LARGURA_PADRAO; };
const gravarLargura = (v: number) => { localStorage.setItem("vc_lista_w", String(v)); ouvintesLargura.forEach((f) => f()); };
import { pedir, ROTULO_SETOR, type Caixa, type Conversa, type Eu, type Familia, type Mensagem } from "./tipos";

/**
 * A tela de conversas: lista a esquerda (fila de leads, minha carteira,
 * setor, resolvidas) e a conversa aberta a direita. No celular, uma de cada
 * vez (?c=<id> abre a conversa). O tempo real chega por SSE.
 */
export default function Inbox({ eu, demo }: { eu: Eu; demo: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const abertaId = params.get("c");
  const supervisiona = eu.papel === "SUPERVISAO" || eu.papel === "GESTAO" || eu.papel === "MASTER";

  const [caixa, setCaixa] = useState<Caixa>("leads");
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState<Conversa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [contagem, setContagem] = useState({ leads: 0, minhas: 0, naoLidas: 0 });
  const [aberta, setAberta] = useState<Conversa | null>(null);
  const [familia, setFamilia] = useState<Familia>({ pacientes: [] });
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [ligado, setLigado] = useState(true);
  // a escolha do som vem do aparelho; `useSyncExternalStore` le sem setState em efeito (regra do React 19)
  const som = useSyncExternalStore(assinarSom, somLigado, () => true);
  const tom = useSyncExternalStore(assinarSom, tomEscolhido, () => "suave" as Tom);
  const [escolhendoSom, setEscolhendoSom] = useState(false);
  // a largura da coluna da lista: a pessoa arrasta a barra entre a lista e a conversa (só no computador)
  const larguraLista = useSyncExternalStore(assinarLargura, lerLargura, () => LARGURA_PADRAO);
  const arrastar = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = larguraLista;
    const alvo = e.currentTarget;
    alvo.setPointerCapture(e.pointerId);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const mover = (ev: PointerEvent) => gravarLargura(Math.round(Math.min(LARGURA_MAX, Math.max(LARGURA_MIN, w0 + ev.clientX - x0))));
    const soltar = () => { document.body.style.cursor = ""; document.body.style.userSelect = ""; window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };
  const naoVistas = useRef(0);
  useEffect(() => {
    // o navegador so toca depois de um gesto: o 1o toque na pagina acorda o audio
    const acorda = () => acordarSom();
    window.addEventListener("pointerdown", acorda, { once: true });
    window.addEventListener("keydown", acorda, { once: true });
    const volta = () => {
      if (document.visibilityState === "visible") {
        naoVistas.current = 0;
        document.title = "Conversas · VittaConsult";
      }
    };
    document.addEventListener("visibilitychange", volta);
    return () => {
      window.removeEventListener("pointerdown", acorda);
      window.removeEventListener("keydown", acorda);
      document.removeEventListener("visibilitychange", volta);
    };
  }, []);
  const abertaRef = useRef<string | null>(null);
  useEffect(() => {
    abertaRef.current = abertaId;
  }, [abertaId]);

  const recarregarLista = useCallback(async () => {
    try {
      const r = await pedir<{ conversas: Conversa[] }>(`/api/conversas?caixa=${caixa}&q=${encodeURIComponent(busca)}`);
      setLista(r.conversas);
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    } finally {
      setCarregando(false);
    }
  }, [caixa, busca]);
  const recarregarContagem = useCallback(async () => {
    try {
      const c = await pedir<{ leads: number; minhas: number; naoLidas: number }>("/api/conversas/contagem");
      setContagem(c);
      window.dispatchEvent(new CustomEvent("vc-nao-lidas", { detail: c.naoLidas }));
    } catch {
      /* fica a anterior */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(recarregarLista, busca ? 250 : 0);
    return () => clearTimeout(t);
  }, [recarregarLista, busca]);
  useEffect(() => {
    const t = setTimeout(recarregarContagem, 0);
    return () => clearTimeout(t);
  }, [recarregarContagem]);

  // abrir a conversa do endereco
  useEffect(() => {
    if (!abertaId) return;
    let vivo = true;
    pedir<{ conversa: Conversa; mensagens: Mensagem[]; familia?: Familia }>(`/api/conversas/${abertaId}`)
      .then((r) => {
        if (!vivo) return;
        setAberta(r.conversa);
        setFamilia(r.familia ?? { pacientes: [] });
        setMensagens(r.mensagens);
        setLista((l) => l.map((c) => (c.id === abertaId ? { ...c, naoLidas: 0 } : c)));
        recarregarContagem();
      })
      .catch((e) => {
        avisar((e as Error).message, { erro: true });
        router.replace("/painel/conversas");
      });
    return () => {
      vivo = false;
    };
  }, [abertaId, router, recarregarContagem]);

  // tempo real: uma conexao so, que sempre chama a versao MAIS NOVA do
  // recarregar (senao um evento atrasado recarregava a aba anterior)
  const recarregarRef = useRef(recarregarLista);
  useEffect(() => {
    recarregarRef.current = recarregarLista;
  }, [recarregarLista]);
  const pendenteLista = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const es = new EventSource("/api/eventos");
    const agendarLista = () => {
      if (pendenteLista.current) clearTimeout(pendenteLista.current);
      pendenteLista.current = setTimeout(() => {
        recarregarRef.current();
        recarregarContagem();
      }, 400);
    };
    const aoMensagem = (ev: MessageEvent) => {
      const { conversaId, mensagem } = JSON.parse(ev.data) as { conversaId: string; mensagem: Mensagem };
      // 🔔 mensagem NOVA de cliente (nao e atualizacao de status): o sininho e, com a aba escondida, o titulo avisa
      if (ev.type === "mensagem" && mensagem.direcao === "ENTRADA") {
        tocarChegada();
        if (document.visibilityState === "hidden") {
          naoVistas.current += 1;
          document.title = `(${naoVistas.current}) Nova mensagem · VittaConsult`;
        }
      }
      if (conversaId === abertaRef.current) {
        setMensagens((ms) => {
          const i = ms.findIndex((m) => m.id === mensagem.id);
          if (i >= 0) return ms.map((m) => (m.id === mensagem.id ? { ...m, ...mensagem } : m));
          return [...ms, mensagem];
        });
        if (mensagem.direcao === "ENTRADA") fetch(`/api/conversas/${conversaId}`).catch(() => {}); // marca como lida (tracinhos azuis)
      }
    };
    es.addEventListener("mensagem", aoMensagem);
    es.addEventListener("mensagem-atualizada", aoMensagem);
    es.addEventListener("conversa", (ev: MessageEvent) => {
      const { conversaId, conversa } = JSON.parse(ev.data) as { conversaId: string; conversa: Partial<Conversa> & { naoLidas?: number } };
      agendarLista();
      if (conversaId === abertaRef.current) setAberta((a) => (a ? { ...a, ...("status" in conversa && typeof conversa.status === "string" ? {} : {}), naoLidas: 0 } : a));
    });
    es.onopen = () => setLigado(true);
    es.onerror = () => setLigado(false);
    return () => {
      es.close();
      if (pendenteLista.current) clearTimeout(pendenteLista.current);
    };
  }, [recarregarContagem]);

  // reserva: se o tempo real cair, a lista se renova a cada 15 s com a aba a vista
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && !ligado) {
        recarregarLista();
        if (abertaRef.current) pedir<{ conversa: Conversa; mensagens: Mensagem[] }>(`/api/conversas/${abertaRef.current}`).then((r) => { setAberta(r.conversa); setMensagens(r.mensagens); }).catch(() => {});
      }
    }, 15000);
    return () => clearInterval(t);
  }, [ligado, recarregarLista]);

  const abrir = (c: Conversa) => router.push(`/painel/conversas?c=${c.id}`);
  const voltar = () => router.push("/painel/conversas");

  const abas = useMemo(() => {
    const a: { k: Caixa; r: string; n?: number }[] = [
      { k: "leads", r: "📥 Leads", n: contagem.leads },
      { k: "minhas", r: "💼 Carteira", n: contagem.minhas },
    ];
    if (supervisiona) a.push({ k: "setor", r: eu.papel === "SUPERVISAO" ? "👥 Meu setor" : "👥 Equipe" });
    a.push({ k: "resolvidas", r: "✅ Resolvidas" });
    return a;
  }, [supervisiona, contagem, eu.papel]);

  const aoEnviou = useCallback((m: Mensagem) => {
    setMensagens((ms) => (ms.some((x) => x.id === m.id) ? ms.map((x) => (x.id === m.id ? m : x)) : [...ms, m]));
  }, []);
  const aoMensagem = aoEnviou;
  const aoAtualizar = useCallback((c: Conversa) => {
    setAberta(c);
    setLista((l) => l.map((x) => (x.id === c.id ? { ...x, ...c, telefone: x.telefone } : x)));
    recarregarContagem();
  }, [recarregarContagem]);

  return (
    <div className="flex h-dvh min-h-0 w-full">
      {/* lista */}
      <aside style={{ "--lista-w": `${larguraLista}px` } as React.CSSProperties} className={`vc-lista @container flex w-full min-w-0 flex-col border-r border-separador bg-fundo lg:w-[var(--lista-w)] lg:shrink-0 ${abertaId ? "hidden lg:flex" : "flex"}`}>
        <div className="px-4 pb-2 pt-[calc(12px+env(safe-area-inset-top,0px))]">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[28px] font-bold tracking-[-0.025em] text-carvao-900">Conversas</h1>
            <div className="relative">
              <button type="button" onClick={() => { acordarSom(); setEscolhendoSom((v) => !v); }} aria-pressed={som} aria-haspopup="menu" aria-expanded={escolhendoSom} aria-label={som ? "Som de mensagem ligado" : "Som de mensagem desligado"} title={som ? `Som de mensagem nova: ${TONS.find((t) => t.k === tom)?.nome ?? "ligado"}` : "Som de mensagem nova: desligado"} className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] transition active:scale-90 ${som ? "bg-vitta-50 text-vitta-700" : "bg-preenche text-carvao-400"}`}>
                {som ? "🔔" : "🔕"}
              </button>
              {escolhendoSom ? (
                <>
                  <button type="button" className="fixed inset-0 z-20 cursor-default" aria-label="Fechar" onClick={() => setEscolhendoSom(false)} />
                  <div role="menu" className="vc-popover absolute left-0 top-9 z-30 w-[230px] rounded-2xl p-1.5" data-testid="menu-som">
                    <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-carvao-400">Som de mensagem nova</p>
                    {TONS.map((t) => (
                      <button key={t.k} type="button" role="menuitemradio" aria-checked={som && tom === t.k} onClick={() => { escolherTom(t.k); ligarSom(true); avisarSom(); ouvirTom(t.k); }} className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition active:scale-[0.98] ${som && tom === t.k ? "bg-vitta-500/12 text-vitta-700" : "text-carvao-800 hover:bg-preenche"}`}>
                        <span className="w-4 text-[13px]">{som && tom === t.k ? "✓" : ""}</span>
                        <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{t.nome}</span><span className="block text-[11px] text-carvao-500">{t.dica}</span></span>
                        <span className="text-[12px] text-carvao-400" aria-hidden>▶</span>
                      </button>
                    ))}
                    <button type="button" role="menuitemradio" aria-checked={!som} onClick={() => { ligarSom(false); avisarSom(); setEscolhendoSom(false); }} className={`mt-0.5 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[14px] font-semibold transition active:scale-[0.98] ${!som ? "bg-preenche text-carvao-900" : "text-carvao-600 hover:bg-preenche"}`}>
                      <span className="w-4 text-[13px]">{!som ? "✓" : ""}</span>🔕 Sem som
                    </button>
                  </div>
                </>
              ) : null}
            </div>
            <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${ligado ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${ligado ? "bg-emerald-500" : "bg-amber-500"}`} />
              {ligado ? "ao vivo" : "reconectando"}
            </span>
          </div>
          {demo ? <p className="mt-1 rounded-xl bg-roxo/10 px-3 py-1.5 text-[12px] font-medium text-roxo">🧪 Modo de teste: clientes fictícios e a Meta simulada. Nada sai pra WhatsApp nenhum.</p> : null}
          <label className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-preenche px-3">
            <Icone nome="busca" className="h-[18px] w-[18px] text-carvao-400" />
            <input value={busca} maxLength={LIMITE.busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, VC-0001 ou telefone" className="w-full bg-transparent text-[15px] text-carvao-900 outline-none placeholder:text-carvao-400" />
            {busca ? <button type="button" onClick={() => setBusca("")} aria-label="Limpar"><Icone nome="fechar" className="h-4 w-4 text-carvao-400" /></button> : null}
          </label>
          <div className="vc-seg mt-3 flex gap-0.5">
            {abas.map((a) => (
              <button key={a.k} type="button" onClick={() => setCaixa(a.k)} aria-pressed={caixa === a.k} title={a.r.replace(/^\S+\s/, "")} className={`flex min-w-0 flex-auto items-center justify-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-[12.5px] font-semibold ${caixa === a.k ? "" : "text-carvao-600"}`}>
                <span className="vc-aba-icone">{a.r.split(" ")[0]}</span><span className="vc-aba-rotulo">{a.r.replace(/^\S+\s/, "")}</span>
                {a.n ? <span className={`rounded-full px-1.5 text-[11px] ${caixa === a.k ? "bg-vitta-500/15 text-vitta-700" : "bg-carvao-900/10"}`}>{a.n}</span> : null}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-[calc(100px+env(safe-area-inset-bottom,0px))] lg:pb-4">
          {carregando ? (
            <p className="px-3 py-10 text-center text-sm text-carvao-400">Carregando…</p>
          ) : !lista.length ? (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-superficie text-carvao-300 shadow-suave"><Icone nome="conversa" className="h-6 w-6" /></span>
              <p className="text-[15px] font-semibold text-carvao-700">{caixa === "leads" ? "Nenhum lead esperando" : caixa === "minhas" ? "Sua carteira está vazia" : "Nada por aqui"}</p>
              <p className="mt-1 text-sm text-carvao-500">{caixa === "leads" ? "Quando um cliente escrever pro WhatsApp da clínica, ele aparece aqui pra equipe toda." : caixa === "minhas" ? "Responda um lead da fila: quem responde, assume." : ""}</p>
            </div>
          ) : (
            lista.map((c) => <LinhaConversa key={c.id} c={c} ativa={c.id === abertaId} onClick={() => abrir(c)} />)
          )}
        </div>
      </aside>

      {/* a barra que a pessoa arrasta pra alargar ou estreitar a lista (computador) */}
      <div role="separator" aria-orientation="vertical" aria-label="Arraste pra mudar a largura da lista" title="Arraste pra mudar a largura da lista" onPointerDown={arrastar} onDoubleClick={() => gravarLargura(LARGURA_PADRAO)} className="vc-alca hidden lg:block" data-testid="alca-lista" />
      {/* conversa */}
      <div className={`min-w-0 flex-1 ${abertaId ? "flex" : "hidden lg:flex"} flex-col`}>
        {aberta && aberta.id === abertaId ? (
          <ConversaAberta key={aberta.id} conversa={aberta} familia={familia} mensagens={mensagens.filter((m) => m.conversaId === aberta.id)} eu={eu} onVoltar={voltar} onEnviou={aoEnviou} onAtualizar={aoAtualizar} onMensagem={aoMensagem} />
        ) : abertaId ? (
          <p className="m-auto text-sm text-carvao-400">Abrindo…</p>
        ) : (
          <div className="vc-fundo-chat m-auto flex h-full w-full flex-col items-center justify-center px-8 text-center">
            <span className="mb-4 flex h-20 w-20 items-center justify-center rounded-[26px] bg-superficie text-vitta-500 shadow-suave"><Icone nome="whatsapp" className="h-10 w-10" /></span>
            <p className="text-[22px] font-bold tracking-[-0.02em] text-carvao-900">{saudacao()}, {eu.nome.split(" ")[0]}!</p>
            <p className="mt-1 max-w-sm text-[15px] text-carvao-500">
              {contagem.leads ? `${contagem.leads} ${contagem.leads === 1 ? "lead esperando" : "leads esperando"} na fila. ` : ""}
              Escolha uma conversa à esquerda pra começar.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function saudacao() {
  const h = (new Date().getUTCHours() + 21) % 24; // hora de Sao Luis
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function LinhaConversa({ c, ativa, onClick }: { c: Conversa; ativa: boolean; onClick: () => void }) {
  const esperando = c.ultimaDirecao === "ENTRADA" && c.status === "ABERTA";
  return (
    <button type="button" onClick={onClick} data-ativa={ativa ? "1" : "0"} className={`vc-linha flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:scale-[0.99] ${ativa ? "" : "hover:bg-preenche"}`}>
      <div className="relative">
        <Avatar nome={c.nome} cor={c.responsavel?.cor ?? "#8e8e93"} tamanho={46} />
        {c.responsavel ? <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full ring-2 ring-fundo" style={{ background: c.responsavel.cor }} title={c.responsavel.nome} /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`truncate text-[15px] ${c.naoLidas ? "font-bold text-carvao-900" : "font-semibold text-carvao-900"}`}>{c.anuncio ? <span title="Veio por um anúncio" className="mr-1 text-[12px]">📣</span> : null}{c.nome}</p>
          <span className={`shrink-0 text-[12px] ${c.naoLidas ? "font-semibold text-vitta-600" : "text-carvao-400"}`}>{quandoCurto(c.ultimaMensagemEm)}</span>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <p className={`min-w-0 flex-1 truncate text-[13px] ${c.naoLidas ? "font-medium text-carvao-800" : "text-carvao-500"}`}>
            {c.ultimaDirecao === "SAIDA" ? <span className="text-carvao-400">Você: </span> : null}
            {c.ultimaPrevia ?? "…"}
          </p>
          {c.setor ? <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${c.setor === "CONSULTAS" ? "bg-petroleo-100 text-petroleo-700" : "bg-roxo/10 text-roxo"}`}>{ROTULO_SETOR[c.setor]}</span> : null}
          {c.naoLidas ? <span key={c.naoLidas} className="vc-respira shrink-0 rounded-full bg-vitta-500 px-1.5 py-0.5 text-[11px] font-bold text-white">{c.naoLidas}</span> : esperando ? <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Esperando resposta" /> : null}
        </div>
      </div>
    </button>
  );
}
