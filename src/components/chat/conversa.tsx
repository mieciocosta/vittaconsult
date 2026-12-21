"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

const lerMinuto = () => Math.floor(Date.now() / 60000) * 60000;
function assinarMinuto(cb: () => void) {
  const t = setInterval(cb, 60000);
  return () => clearInterval(t);
}
import { Icone } from "../icones";
import { Avatar } from "../ui";
import { avisar } from "../ilha";
import Balao from "./balao";
import Gravador from "./gravador";
import { rotuloDia } from "@/lib/datas";
import { corDoNome, pedir, ROTULO_SETOR, type Conversa, type Eu, type Familia, type Mensagem } from "./tipos";
import FaixaFamilia from "./faixa-familia";
import FolhaCartao from "./folha-cartao";
import AnuncioDestaque from "./anuncio-destaque";
import { INSTAGRAM, mensagemEndereco } from "@/lib/cartao";
import { tocarEnvio } from "@/lib/som";
import { Campo, Escolhas } from "@/components/formulario";
import { LIMITE } from "@/lib/limites";
import { ETAPAS } from "@/lib/etapas";
import { filtroConteudo, filtroLinks } from "@/lib/travas-regras";

/* 🎯 Pra fechar: textos que a atendente pode mudar antes de enviar (sem R$, sem travessão) */
const MSG_SITE = "🌐 Conheça a Vittalis Saúde, nossos atendimentos e a nossa equipe: https://www.vittalissaude.com.br";
function convitePlano(c: { nome: string; setor: string | null }) {
  const nome = c.nome.startsWith("Cliente VC-") ? "" : `, ${c.nome.split(" ")[0]}`;
  if (c.setor === "CONSULTAS")
    return `Olá${nome}! 💙 Além da consulta, temos o acompanhamento contínuo com a nossa equipe, pra cuidar do seu pequeno de perto e com prioridade na agenda. Posso te explicar como funciona?`;
  return `Olá${nome}! 💙 Pra que o desenvolvimento do seu pequeno avance de verdade, a gente indica o nosso Plano Terapêutico: sessões fixas na semana, com a mesma profissional e acompanhamento de perto da evolução. Posso te mostrar como fica a rotina?`;
}

/* recados prontos da transferência: o comum vira toque, o resto se escreve */
const RECADOS = ["Quer horário de manhã", "Quer horário à tarde", "Já mandei os valores", "Pediu pra ligar", "Está decidindo com a família"];

type Modelo = { nome: string; idioma: string; categoria: string; corpo: string; variaveis: number; cabecalho: string | null; rodape: string | null };
type Colega = { id: string; nome: string; cor: string; papel: string; setores: string[] };
type Resposta = { id: string; atalho: string; titulo: string; texto: string };

/**
 * A conversa aberta: cabecalho, baloes e a caixa de escrever. Igual ao
 * WhatsApp: Enter envia, Shift+Enter quebra linha, clipe anexa, microfone
 * grava. Nada sai sozinho: toda mensagem sai porque alguem tocou em enviar.
 */
export default function ConversaAberta({
  conversa,
  familia,
  mensagens,
  eu,
  onVoltar,
  onEnviou,
  onAtualizar,
  onMensagem,
}: {
  conversa: Conversa;
  familia?: Familia;
  mensagens: Mensagem[];
  eu: Eu;
  onVoltar: () => void;
  onEnviou: (m: Mensagem) => void;
  onAtualizar: (c: Conversa) => void;
  onMensagem: (m: Mensagem) => void;
}) {
  // a frase pronta dos Clientes em Potencial chega pela sessao (vc_rascunho_<id>): entra na caixa, nunca sai sozinha
  const [texto, setTexto] = useState(() => (typeof window === "undefined" ? "" : sessionStorage.getItem(`vc_rascunho_${conversa.id}`) ?? ""));
  useEffect(() => {
    sessionStorage.removeItem(`vc_rascunho_${conversa.id}`);
  }, [conversa.id]);
  const [nota, setNota] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [respondendo, setRespondendo] = useState<Mensagem | null>(null);
  const [folha, setFolha] = useState<"transferir" | "modelo" | "renomear" | "cartao" | null>(null);
  const [midiaAberta, setMidiaAberta] = useState<Mensagem | null>(null);
  const [respostas, setRespostas] = useState<Resposta[]>([]);
  // respostas prontas: digitou "/" no comeco, aparece a lista pra escolher
  useEffect(() => {
    pedir<{ respostas: Resposta[] }>("/api/respostas").then((r) => setRespostas(r.respostas)).catch(() => {});
  }, []);
  const sugestoes = useMemo(() => {
    if (!texto.startsWith("/") || texto.includes("\n")) return [];
    const q = texto.slice(1).toLowerCase();
    return respostas.filter((r) => r.atalho.startsWith(q) || r.titulo.toLowerCase().includes(q)).slice(0, 6);
  }, [texto, respostas]);
  const fim = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const caixa = useRef<HTMLTextAreaElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  // o relogio anda a cada minuto pra janela de 24h fechar na tela sem recarregar
  const agora = useSyncExternalStore(assinarMinuto, lerMinuto, lerMinuto);
  const janelaAberta = !!conversa.janelaAte && new Date(conversa.janelaAte).getTime() > agora;
  const restaJanela = conversa.janelaAte ? Math.max(0, Math.round((new Date(conversa.janelaAte).getTime() - agora) / 60000)) : 0;

  // rola pro fim quando chega mensagem (se a pessoa ja estava perto do fim)
  const ultimoId = mensagens[mensagens.length - 1]?.id;
  useEffect(() => {
    const el = lista.current;
    if (!el) return;
    const perto = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (perto || mensagens.length <= 60) fim.current?.scrollIntoView({ block: "end" });
  }, [ultimoId, mensagens.length]);
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [conversa.id]);

  const porId = useMemo(() => new Map(mensagens.filter((m) => m.waId).map((m) => [m.waId!, m])), [mensagens]);

  const enviarTexto = useCallback(async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    try {
      const { mensagem } = await pedir<{ mensagem: Mensagem }>(`/api/conversas/${conversa.id}/mensagens`, {
        method: "POST",
        body: JSON.stringify(nota ? { tipo: "NOTA", texto: t } : { tipo: "TEXTO", texto: t, respostaA: respondendo?.waId ?? null }),
      });
      setTexto("");
      setRespondendo(null);
      tocarEnvio();
      onEnviou(mensagem);
      caixa.current?.focus();
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    } finally {
      setEnviando(false);
    }
  }, [texto, enviando, nota, conversa.id, respondendo, onEnviou]);

  async function enviarArquivo(f: File | Blob, tipo: "IMAGEM" | "AUDIO" | "VIDEO" | "DOCUMENTO", nome: string, legenda?: string) {
    const fd = new FormData();
    fd.set("arquivo", f, nome);
    fd.set("tipo", tipo);
    if (legenda) fd.set("legenda", legenda);
    if (respondendo?.waId) fd.set("respostaA", respondendo.waId);
    const { mensagem } = await pedir<{ mensagem: Mensagem }>(`/api/conversas/${conversa.id}/mensagens`, { method: "POST", body: fd });
    setRespondendo(null);
    onEnviou(mensagem);
  }

  async function aoEscolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const tipo = f.type.startsWith("image/") ? "IMAGEM" : f.type.startsWith("video/") ? "VIDEO" : f.type.startsWith("audio/") ? "AUDIO" : "DOCUMENTO";
    const lim = tipo === "DOCUMENTO" ? 100 : tipo === "IMAGEM" ? 25 : 16;
    if (f.size > lim * 1048576) return avisar(`Arquivo grande demais: o WhatsApp aceita até ${lim} MB.`, { erro: true });
    setEnviando(true);
    try {
      await enviarArquivo(f, tipo, f.name, texto.trim() || undefined);
      setTexto("");
    } catch (err) {
      avisar((err as Error).message, { erro: true });
    } finally {
      setEnviando(false);
    }
  }

  async function acao(corpo: Record<string, unknown>, feito: string) {
    try {
      const { conversa: c } = await pedir<{ conversa: Conversa }>(`/api/conversas/${conversa.id}`, { method: "PATCH", body: JSON.stringify(corpo) });
      if (c) onAtualizar({ ...c, telefone: conversa.telefone });
      avisar(feito);
      setFolha(null);
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  }

  async function reenviar(m: Mensagem) {
    try {
      const { mensagem } = await pedir<{ mensagem: Mensagem }>(`/api/mensagens/${m.id}`, { method: "POST", body: JSON.stringify({ acao: "reenviar" }) });
      onMensagem(mensagem);
      if (mensagem.status !== "FALHOU") avisar("Reenviada");
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  }
  async function reagir(m: Mensagem, emoji: string) {
    try {
      await pedir(`/api/mensagens/${m.id}`, { method: "POST", body: JSON.stringify({ acao: "reagir", emoji }) });
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  }

  // quanto tempo o cliente esta esperando (falou por ultimo): no VittaHub isso fica a vista no cabecalho
  const esperandoMin = conversa.ultimaDirecao === "ENTRADA" && conversa.status !== "RESOLVIDA" ? Math.max(0, Math.round((agora - new Date(conversa.ultimaMensagemEm).getTime()) / 60000)) : null;
  const esperandoTxt = esperandoMin === null ? "" : esperandoMin < 60 ? `${esperandoMin} min` : esperandoMin < 1440 ? `${Math.floor(esperandoMin / 60)} h` : `${Math.floor(esperandoMin / 1440)} d`;
  const telDiscar = conversa.telefone.includes("•") ? "" : conversa.telefone.replace(/\D/g, "");

  // os atalhos ESCREVEM na caixa (somam ao que já estava escrito); a atendente confere e envia
  const escrever = (t: string) => {
    setTexto((v) => (v.trim() && t !== "/" ? `${v.trimEnd()}\n\n${t}` : t));
    caixa.current?.focus();
  };

  const podeGerir = eu.papel === "MASTER" || eu.papel === "GESTAO" || conversa.minha || (eu.papel === "SUPERVISAO" && (!conversa.setor || eu.setores.includes(conversa.setor)));

  // grupos por dia, com a pilula de data
  const grupos = useMemo(() => {
    const out: { dia: string; itens: Mensagem[] }[] = [];
    for (const m of mensagens) {
      const dia = rotuloDia(m.criadaEm);
      const u = out[out.length - 1];
      if (u && u.dia === dia) u.itens.push(m);
      else out.push({ dia, itens: [m] });
    }
    return out;
  }, [mensagens]);

  return (
    <section className="flex h-full min-h-0 flex-1 flex-col">
      {/* cabecalho */}
      <header className="vc-cabecalho-chat vidro sticky top-0 z-10 flex items-center gap-2 border-b border-separador px-2 py-2 lg:px-4">
        <button type="button" onClick={onVoltar} aria-label="Voltar pra lista" className="flex h-10 w-10 items-center justify-center rounded-full text-carvao-600 transition active:scale-90 lg:hidden">
          <Icone nome="voltar" className="h-6 w-6" />
        </button>
        <Avatar nome={conversa.nome} cor={corDoNome(conversa.nome)} tamanho={42} />
        <button type="button" onClick={() => setFolha("renomear")} title="Corrigir o nome do cliente" className="min-w-0 flex-1 text-left">
          <p className="truncate text-[16px] font-bold tracking-tight text-carvao-900">{conversa.nome}</p>
          <p className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[12px] text-carvao-500">
            <span className="vc-tag shrink-0">{conversa.codigo}</span>
            <span className="hidden truncate sm:inline">{conversa.telefone}</span>
            {esperandoMin !== null ? <span className="vc-esperando hidden shrink-0 sm:inline" title={`Cliente esperando resposta há ${esperandoTxt}`}>⏳ esperando {esperandoTxt}</span> : null}
          </p>
        </button>
        {telDiscar ? (
          <a href={`tel:+${telDiscar}`} aria-label="Ligar pro cliente" title="Ligar pro cliente" className="hidden h-10 w-10 items-center justify-center rounded-full text-carvao-600 transition hover:bg-preenche active:scale-90 sm:flex">
            <Icone nome="telefone" className="h-5 w-5" />
          </a>
        ) : null}
        {!conversa.responsavel ? (
          <button type="button" onClick={() => acao({ acao: "assumir" }, "Agora é da sua carteira")} className="botao-primario h-9 px-3.5 text-[13px]">
            Assumir
          </button>
        ) : null}
        {podeGerir ? (
          <>
            <button type="button" onClick={() => setFolha("transferir")} aria-label="Transferir" title="Transferir" className="flex h-10 w-10 items-center justify-center rounded-full text-carvao-600 transition hover:bg-preenche active:scale-90">
              <Icone nome="transferir" className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => acao({ acao: "resolver", resolvida: conversa.status !== "RESOLVIDA" }, conversa.status === "RESOLVIDA" ? "Reaberta" : "Marcada como resolvida")} aria-label={conversa.status === "RESOLVIDA" ? "Reabrir" : "Resolver"} title={conversa.status === "RESOLVIDA" ? "Reabrir" : "Marcar como resolvida"} className={`flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-preenche active:scale-90 ${conversa.status === "RESOLVIDA" ? "text-emerald-600" : "text-carvao-600"}`}>
              <Icone nome="check" className="h-5 w-5" />
            </button>
          </>
        ) : null}
      </header>

      {/* faixa de contexto no jeito do VittaHub: setor, quem cuida e a etapa do funil (um toque muda; nada vai pro cliente) */}
      <div className="vc-contexto" data-testid="contexto-conversa">
        <div className="vc-contexto-linha">
          <span className="vc-cx-item"><b>Interesse</b>{conversa.setor ? ROTULO_SETOR[conversa.setor] : "A definir"}</span>
          <span className="vc-cx-item"><b>Responsável</b>{conversa.responsavel ? (conversa.minha ? "Você" : conversa.responsavel.nome.split(" ")[0]) : "Sem dona"}</span>
          {esperandoMin !== null ? <span className="vc-esperando sm:hidden">⏳ esperando {esperandoTxt}</span> : null}
          {telDiscar ? (
            <a href={`tel:+${telDiscar}`} className="vc-cx-item vc-cx-ligar sm:hidden"><Icone nome="telefone" className="h-3.5 w-3.5" />Ligar</a>
          ) : null}
        </div>
        <div className="vc-etapas" role="radiogroup" aria-label="Etapa do atendimento" data-testid="etapas">
          {ETAPAS.map((e, k) => {
            const atual = ETAPAS.findIndex((x) => x.k === (conversa.etapa ?? "contato"));
            const estado = e.k === (conversa.etapa ?? "contato") ? "atual" : e.k !== "perdido" && atual >= 0 && k < atual && ETAPAS[atual].k !== "perdido" ? "feita" : "";
            return (
              <button
                key={e.k}
                type="button"
                role="radio"
                aria-checked={estado === "atual"}
                disabled={!podeGerir}
                title={e.dica}
                data-estado={estado || undefined}
                data-perdido={e.k === "perdido" || undefined}
                onClick={() => (e.k === (conversa.etapa ?? "contato") ? null : acao({ acao: "etapa", etapa: e.k }, `Etapa: ${e.r}`))}
                className="vc-etapa"
              >
                {estado === "feita" ? <Icone nome="check" className="h-3 w-3" /> : null}
                {e.r}
              </button>
            );
          })}
        </div>
        <p className="vc-etapa-dica"><b>Pra avançar:</b> {ETAPAS.find((e) => e.k === (conversa.etapa ?? "contato"))?.dica}</p>
      </div>

      {/* faixa de contexto: quem e o paciente (vem do VittaMed) e o anuncio */}
      {familia?.pacientes.length ? <FaixaFamilia familia={familia} /> : null}
      {conversa.anuncio ? <AnuncioDestaque conversa={conversa} onEscrever={(t) => { setTexto(t); caixa.current?.focus(); }} /> : null}

      {/* mensagens */}
      <div ref={lista} className="vc-fundo-chat min-h-0 flex-1 overflow-y-auto px-3 py-3 lg:px-6">
        {grupos.map((g) => (
          <div key={g.dia + g.itens[0].id}>
            <div className="sticky top-1 z-[1] my-3 flex justify-center">
              <span className="rounded-full bg-superficie/95 px-3 py-1 text-[12px] font-semibold text-carvao-600 shadow-suave ring-1 ring-separador backdrop-blur-md">{g.dia}</span>
            </div>
            {g.itens.map((m, i) => (
              <Balao key={m.id} m={m} anterior={i ? g.itens[i - 1] : null} citada={m.respostaA ? (porId.get(m.respostaA) ?? null) : null} onReenviar={reenviar} onReagir={reagir} onResponder={setRespondendo} onAbrirMidia={setMidiaAberta} />
            ))}
          </div>
        ))}
        {!mensagens.length ? <p className="py-10 text-center text-sm text-carvao-400">Ainda não há mensagens aqui.</p> : null}
        <div ref={fim} className="h-2" />
      </div>

      {/* caixa de escrever */}
      <footer className="vidro border-t border-separador px-2 pb-[max(8px,env(safe-area-inset-bottom,0px))] pt-2 lg:px-4">
        {/* atalhos que ESCREVEM na caixa (nada sai sozinho): o cartão oficial e o endereço, da mesma fonte */}
        {!nota && !conversa.optOut && janelaAberta ? (
          <div className="vc-pra-fechar mb-2" data-testid="pra-fechar">
            {/* 🎯 Pra fechar, igual ao VittaHub (16/12, "é pra ficar igual ao VittaHub"): ligar, oferecer o plano,
                agendar, endereço, site, Instagram e as respostas prontas. Tudo ESCREVE na caixa; nada sai sozinho. */}
            <span className="vc-pra-fechar-rot">🎯 Pra fechar</span>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
              {telDiscar ? <a href={`tel:+${telDiscar}`} title="Ligar pro cliente: sem ligação não tem venda" aria-label="Ligar pro cliente" className="vc-atalho verde"><Icone nome="telefone" className="h-4 w-4" />Ligar</a> : null}
              <button type="button" onClick={() => escrever(convitePlano(conversa))} title="Escrever na caixa o convite do Plano Terapêutico" aria-label="Oferecer plano" className="vc-atalho ouro"><Icone nome="diamante" className="h-4 w-4" />Plano</button>
              <button type="button" onClick={() => setFolha("cartao")} title="Cartão de agendamento" aria-label="Cartão de agendamento" className="vc-atalho"><Icone nome="calendario" className="h-4 w-4" />Agendar</button>
              <button type="button" onClick={() => escrever(mensagemEndereco())} title="Pôr o endereço da clínica na caixa" aria-label="Endereço" className="vc-atalho"><Icone nome="pino" className="h-4 w-4" />Endereço</button>
              <button type="button" onClick={() => escrever(MSG_SITE)} title="Pôr o link do site na caixa" aria-label="Enviar site" className="vc-atalho"><Icone nome="compartilhar" className="h-4 w-4" />Site</button>
              <button type="button" onClick={() => escrever(INSTAGRAM)} title="Pôr o Instagram da clínica na caixa" aria-label="Enviar Instagram" className="vc-atalho"><Icone nome="camera" className="h-4 w-4" />Instagram</button>
              {respostas.length ? <button type="button" onClick={() => escrever("/")} title="Respostas prontas da clínica" aria-label="Respostas prontas" className="vc-atalho"><Icone nome="conversa" className="h-4 w-4" />Respostas</button> : null}
            </div>
          </div>
        ) : null}
        {conversa.optOut ? (
          <p className="mb-2 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700" data-testid="aviso-optout">🚫 O cliente pediu pra não receber mensagens da clínica: modelo não sai mais. {janelaAberta ? "Responda só o que ele perguntar." : "Só dá pra responder se ele escrever de novo."}</p>
        ) : !janelaAberta && !nota ? (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">
            <span className="flex-1">⏳ Passaram 24h desde a última mensagem do cliente. Pela regra da Meta, agora só sai um <b>modelo aprovado</b>.</span>
            <button type="button" onClick={() => setFolha("modelo")} className="rounded-[8px] bg-amber-500 px-3 py-1 font-semibold text-white">Escolher modelo</button>
          </div>
        ) : janelaAberta && restaJanela < 180 && !nota ? (
          <p className="mb-2 px-1 text-[12px] text-amber-700">⏳ A janela de 24h fecha em {restaJanela >= 60 ? `${Math.floor(restaJanela / 60)} h ${restaJanela % 60} min` : `${restaJanela} min`}. Depois, só modelo aprovado.</p>
        ) : null}
        {respondendo ? (
          <div className="mb-2 flex items-center gap-2 rounded-xl border-l-4 border-vitta-500 bg-preenche px-3 py-1.5 text-[13px]">
            <span className="min-w-0 flex-1 truncate text-carvao-700">↩ {respondendo.texto || respondendo.arquivoNome || "Mídia"}</span>
            <button type="button" onClick={() => setRespondendo(null)} aria-label="Cancelar resposta" className="text-carvao-500"><Icone nome="fechar" className="h-4 w-4" /></button>
          </div>
        ) : null}
        {sugestoes.length ? (
          <div className="mb-2 overflow-hidden rounded-2xl bg-superficie shadow-elevado">
            {sugestoes.map((r) => (
              <button key={r.id} type="button" onClick={() => { setTexto(r.texto); caixa.current?.focus(); }} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-preenche">
                <code className="rounded-full bg-vitta-50 px-2 py-0.5 text-[12px] font-semibold text-vitta-700">/{r.atalho}</code>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-carvao-900">{r.titulo}</span>
                  <span className="block truncate text-[12px] text-carvao-500">{r.texto}</span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
        {gravando ? (
          <Gravador
            onCancelar={() => setGravando(false)}
            onEnviar={async (blob) => {
              try {
                await enviarArquivo(blob, "AUDIO", `audio.${blob.type.includes("mp4") ? "m4a" : "webm"}`);
                setGravando(false);
              } catch (e) {
                avisar((e as Error).message, { erro: true });
                throw e;
              }
            }}
          />
        ) : (
          <div className="flex items-end gap-1.5">
            <button type="button" onClick={() => setNota((v) => !v)} aria-pressed={nota} title={nota ? "Voltar a escrever pro cliente" : "Nota interna (só a equipe vê)"} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-90 ${nota ? "bg-amber-400 text-amber-950" : "text-carvao-500 hover:bg-preenche"}`}>
              <Icone nome="nota" className="h-[22px] w-[22px]" />
            </button>
            <input ref={arquivo} type="file" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={aoEscolherArquivo} />
            <button type="button" onClick={() => arquivo.current?.click()} disabled={nota || !janelaAberta} aria-label="Anexar arquivo" title="Foto, vídeo, PDF" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-carvao-500 transition hover:bg-preenche active:scale-90 disabled:opacity-30">
              <Icone nome="clipe" className="h-[22px] w-[22px]" />
            </button>
            <div className={`flex min-w-0 flex-1 items-end rounded-[22px] px-4 py-2 ring-1 ring-inset transition ${nota ? "vc-nota ring-amber-400/40" : "bg-superficie ring-separador focus-within:ring-vitta-500/60"}`}>
              <textarea
                ref={caixa}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    enviarTexto();
                  }
                }}
                rows={1}
                maxLength={nota ? LIMITE.nota : LIMITE.mensagem}
                placeholder={nota ? "Nota interna: só a equipe vê" : !janelaAberta ? (conversa.optOut ? "Cliente pediu pra não receber" : "Fora da janela de 24h: escolha um modelo") : "Mensagem"}
                disabled={!nota && !janelaAberta}
                className="vc-caixa w-full resize-none bg-transparent text-[16px] leading-6 text-inherit outline-none placeholder:text-carvao-400 disabled:opacity-50"
              />
            </div>
            {texto.trim() ? (
              <button type="button" onClick={enviarTexto} disabled={enviando} aria-label="Enviar" className="vc-enviar flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-50">
                {enviando ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Icone nome="enviar" className="h-5 w-5" />}
              </button>
            ) : (
              <button type="button" onClick={() => setGravando(true)} disabled={nota || !janelaAberta || enviando} aria-label="Gravar áudio" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-botao text-white transition active:scale-90 disabled:opacity-30">
                <Icone nome="microfone" className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
      </footer>

      {folha === "transferir" ? <FolhaTransferir eu={eu} conversa={conversa} onFechar={() => setFolha(null)} onEscolher={(id, recado) => acao({ acao: "transferir", paraId: id, recado }, id ? "Transferida" : "Devolvida pra fila de leads")} onSetor={(setor) => acao({ acao: "setor", setor }, setor ? `Setor: ${ROTULO_SETOR[setor]}` : "Setor limpo")} /> : null}
      {folha === "modelo" ? <FolhaModelo conversa={conversa} onFechar={() => setFolha(null)} onEnviado={(m) => { onEnviou(m); setFolha(null); }} /> : null}
      {folha === "cartao" ? <FolhaCartao conversa={conversa} familia={familia} mensagens={mensagens} onFechar={() => setFolha(null)} onUsar={(t) => { setTexto(t); setFolha(null); setTimeout(() => caixa.current?.focus(), 50); }} /> : null}
      {folha === "renomear" ? <FolhaRenomear conversa={conversa} onFechar={() => setFolha(null)} onSalvar={(nome) => acao({ acao: "renomear", nome }, "Nome atualizado")} /> : null}
      {midiaAberta?.midiaId ? (
        <button type="button" onClick={() => setMidiaAberta(null)} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-4" aria-label="Fechar">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/midia/${midiaAberta.midiaId}`} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
        </button>
      ) : null}
    </section>
  );
}

function Folha({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const ao = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", ao);
    return () => window.removeEventListener("keydown", ao);
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <button type="button" aria-label="Fechar" onClick={onFechar} className="absolute inset-0 bg-black/30" />
      <div className="relative max-h-[86dvh] w-full overflow-y-auto rounded-t-[28px] bg-fundo p-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] shadow-elevado lg:max-w-md lg:rounded-[28px]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-carvao-300 lg:hidden" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[20px] font-bold tracking-[-0.02em] text-carvao-900">{titulo}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full bg-preenche text-carvao-600"><Icone nome="fechar" className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FolhaTransferir({ eu, conversa, onFechar, onEscolher, onSetor }: { eu: Eu; conversa: Conversa; onFechar: () => void; onEscolher: (id: string | null, recado: string) => void; onSetor: (setor: "CONSULTAS" | "TERAPIAS" | null) => void }) {
  const [equipe, setEquipe] = useState<Colega[]>([]);
  const [recado, setRecado] = useState("");
  useEffect(() => {
    pedir<{ equipe: Colega[] }>("/api/equipe").then((r) => setEquipe(r.equipe)).catch(() => setEquipe([]));
  }, []);
  return (
    <Folha titulo="Transferir atendimento" onFechar={onFechar}>
      <div className="mb-4 grid gap-4">
        <Campo rotulo="Setor da conversa" dica="Toque de novo pra limpar">
          <Escolhas opcoes={(["CONSULTAS", "TERAPIAS"] as const).map((s) => ({ v: s, r: ROTULO_SETOR[s] }))} valor={conversa.setor ?? ""} limpar onChange={(v) => onSetor((v || null) as "CONSULTAS" | "TERAPIAS" | null)} />
        </Campo>
        <Campo rotulo="Recado pra quem recebe" opcional dica="Vira nota interna, nunca vai ao cliente">
          <Escolhas tamanho="sm" opcoes={RECADOS.map((r) => ({ v: r, r }))} valor={RECADOS.includes(recado) ? recado : ""} limpar onChange={(v) => setRecado(v)} />
          <textarea value={recado} onChange={(e) => setRecado(e.target.value)} rows={2} maxLength={LIMITE.recado} className="campo mt-2" placeholder="Ou escreva o seu" />
        </Campo>
      </div>
      <p className="mb-2 text-[13px] font-semibold text-carvao-700">Passar para</p>
      <div className="cartao divide-y divide-separador overflow-hidden">
        {equipe.filter((c) => c.id !== eu.id && c.id !== conversa.responsavel?.id).map((c) => (
          <button key={c.id} type="button" onClick={() => onEscolher(c.id, recado)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-preenche active:scale-[0.99]">
            <Avatar nome={c.nome} cor={c.cor} tamanho={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-carvao-900">{c.nome}</span>
              <span className="block text-[12px] text-carvao-500">{c.setores.map((s) => ROTULO_SETOR[s as "CONSULTAS"] ?? s).join(" · ") || "sem setor"}</span>
            </span>
            <Icone nome="seta" className="h-4 w-4 text-carvao-400" />
          </button>
        ))}
        {conversa.responsavel ? (
          <button type="button" onClick={() => onEscolher(null, recado)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-semibold text-carvao-700 transition hover:bg-preenche">
            📥 Devolver pra fila de leads
          </button>
        ) : null}
      </div>
    </Folha>
  );
}

function FolhaModelo({ conversa, onFechar, onEnviado }: { conversa: Conversa; onFechar: () => void; onEnviado: (m: Mensagem) => void }) {
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState<Modelo | null>(null);
  const [params, setParams] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [travas, setTravas] = useState<{ ok: boolean; motivo: string | null; usadosSemana: number; limiteSemana: number } | null>(null);
  const [ocultos, setOcultos] = useState(0);
  useEffect(() => {
    type R = { modelos: Modelo[]; ocultos?: number; travas?: typeof travas; erro?: string };
    pedir<R>(`/api/modelos?c=${encodeURIComponent(conversa.id)}`)
      .then((r) => { setModelos(r.modelos); setOcultos(r.ocultos ?? 0); setTravas(r.travas ?? null); if (r.erro) setErro(r.erro); })
      .catch((e) => { setModelos([]); setErro(e.message); });
  }, [conversa.id]);
  // 🛡️ a mesma régua do servidor (lib/travas-regras): avisa antes de a pessoa tentar
  const filtro = (() => {
    const t = params.join(" \n ");
    const c = filtroConteudo(t);
    if (!c.ok) return `${c.motivo}: modelo não fala de preço, promoção nem nome de remédio`;
    const l = filtroLinks(t);
    return l.ok ? null : l.motivo;
  })();
  async function enviar() {
    if (!escolhido) return;
    setEnviando(true);
    try {
      const { mensagem } = await pedir<{ mensagem: Mensagem }>(`/api/conversas/${conversa.id}/mensagens`, { method: "POST", body: JSON.stringify({ tipo: "MODELO", nome: escolhido.nome, parametros: params }) });
      onEnviado(mensagem);
      avisar("Modelo enviado");
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    } finally {
      setEnviando(false);
    }
  }
  const previa = escolhido ? escolhido.corpo.replace(/\{\{(\d+)\}\}/g, (_x, n: string) => params[Number(n) - 1] || `[${n}]`) : "";
  return (
    <Folha titulo="Modelo aprovado pela Meta" onFechar={onFechar}>
      {/* 🛡️ travas contra banimento (as mesmas do VittaHub): a tela diz antes, o servidor confere de novo */}
      {travas && !travas.ok ? (
        <p className="mb-3 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700" data-testid="trava-modelo">🛡️ Agora não sai modelo pra este cliente: {travas.motivo}.</p>
      ) : (
        <p className="mb-3 rounded-xl bg-preenche px-3 py-2 text-[12.5px] leading-relaxed text-carvao-600" data-testid="regras-modelo">
          🛡️ Modelo é a clínica puxando a conversa, e a Meta é rígida com isso. Só de seg a sáb, das 8h às 19h, no máximo {travas?.limiteSemana ?? 2} por cliente na semana
          {travas ? ` (este já recebeu ${travas.usadosSemana})` : ""}, sem preço, desconto ou promoção e com link só do site da clínica.
        </p>
      )}
      {modelos === null ? <p className="text-sm text-carvao-500">Buscando os modelos…</p> : null}
      {erro ? <p className="mb-3 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">{erro}</p> : null}
      {modelos && !modelos.length && !erro ? <p className="text-sm text-carvao-500">Nenhum modelo de utilidade aprovado ainda. A direção cria os modelos (categoria Utilidade) no Gerenciador do WhatsApp (Meta) e, aprovados, eles aparecem aqui.</p> : null}
      {ocultos ? <p className="mb-2 text-[12px] text-carvao-400">{ocultos} {ocultos === 1 ? "modelo de marketing ficou" : "modelos de marketing ficaram"} de fora: pelo VittaConsult só sai modelo de utilidade.</p> : null}
      {!escolhido ? (
        <div className="cartao divide-y divide-separador overflow-hidden">
          {modelos?.map((m) => (
            <button key={m.nome + m.idioma} type="button" onClick={() => { setEscolhido(m); setParams(Array(m.variaveis).fill("")); }} className="block w-full px-4 py-3 text-left transition hover:bg-preenche">
              <span className="block text-[15px] font-semibold text-carvao-900">{m.nome.replace(/_/g, " ")}</span>
              <span className="mt-0.5 line-clamp-2 block text-[13px] text-carvao-500">{m.corpo}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {params.map((p, i) => (
            <input key={i} value={p} maxLength={LIMITE.variavelModelo} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} className="campo" placeholder={`Variável {{${i + 1}}}`} />
          ))}
          <div className="rounded-2xl bg-[#0a9ea8] px-4 py-3 text-[15px] text-white"><p className="whitespace-pre-wrap">{previa}</p></div>
          {filtro ? <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700" data-testid="filtro-modelo">🛡️ Não sai assim: {filtro}.</p> : null}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEscolhido(null)} className="botao-secundario">Outro modelo</button>
            <button type="button" onClick={enviar} disabled={enviando || params.some((p) => !p.trim()) || !!filtro || (travas ? !travas.ok : false)} className="botao-primario flex-1">Enviar pro cliente</button>
          </div>
        </div>
      )}
    </Folha>
  );
}

function FolhaRenomear({ conversa, onFechar, onSalvar }: { conversa: Conversa; onFechar: () => void; onSalvar: (nome: string) => void }) {
  const [nome, setNome] = useState(conversa.nome.startsWith("Cliente VC-") ? "" : conversa.nome);
  return (
    <Folha titulo="Nome do cliente" onFechar={onFechar}>
      <form onSubmit={(e) => { e.preventDefault(); onSalvar(nome); }} className="grid gap-3">
        <Campo rotulo="Nome como a equipe conhece" htmlFor="rn-nome" dica={`${conversa.codigo} · ${conversa.telefone}. Vale mais que o nome do perfil do WhatsApp.`}>
          <input id="rn-nome" value={nome} maxLength={LIMITE.nome} onChange={(e) => setNome(e.target.value)} className="campo" placeholder="Mariana (mãe do Theo)" autoFocus />
        </Campo>
        <div className="vc-acoes">
          <button type="submit" className="botao-primario" disabled={!nome.trim()}>Salvar</button>
          <button type="button" onClick={onFechar} className="botao-secundario">Cancelar</button>
        </div>
      </form>
    </Folha>
  );
}
