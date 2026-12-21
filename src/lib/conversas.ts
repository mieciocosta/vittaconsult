import "server-only";
import { lerCartao } from "./cartao";
import { registrarToque } from "./anuncios";
import { prisma } from "./prisma";
import { emitir } from "./eventos";
import { auditar } from "./auditoria";
import { podeEscrever, podeGerir, podeVer, whereVisivel, telefoneNaLista, nomeDeExibicao, codigoCliente, formatarTelefone } from "./permissoes";
import type { Sessao } from "./auth";
import type { Direcao, Setor, StatusMensagem, TipoMensagem } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import * as wa from "./whatsapp";
import { cabe } from "./limites";
import { inicioDoDia } from "./datas";
import { ehEtapa } from "./etapas";
import { ehPedidoDeParar, categoriaPermitida } from "./travas-regras";
import { podeIniciar, registrarBloqueio } from "./travas";

/** O Prisma 7 guarda Bytes como Uint8Array sobre ArrayBuffer puro: o Buffer vira uma copia nesse formato. */
export function paraBytes(buf: Buffer): Uint8Array<ArrayBuffer> {
  const u = new Uint8Array(buf.byteLength);
  u.set(buf);
  return u;
}

/**
 * O coracao do CRM: as conversas.
 *
 * Tudo que entra (webhook, simulador) e tudo que sai (a equipe escrevendo)
 * passa por aqui, pra lista, a conversa aberta e o tempo real contarem a
 * mesma historia. A midia (bytes) mora na tabela `midias` e nunca viaja na
 * lista nem no tempo real: a tela busca por /api/midia/:id quando precisar.
 */

const PREVIA: Partial<Record<TipoMensagem, string>> = {
  IMAGEM: "📷 Foto",
  AUDIO: "🎤 Áudio",
  VIDEO: "🎥 Vídeo",
  DOCUMENTO: "📎 Documento",
  FIGURINHA: "🎭 Figurinha",
  LOCALIZACAO: "📍 Localização",
  CONTATO: "👤 Contato",
  NOTA: "📝 Nota interna",
  MODELO: "📨 Modelo",
};

export function previaDe(tipo: TipoMensagem, texto: string | null, arquivoNome?: string | null) {
  if (tipo === "TEXTO" || tipo === "BOTAO" || tipo === "SISTEMA" || tipo === "NAO_SUPORTADA") return (texto ?? "").slice(0, 120);
  const base = PREVIA[tipo] ?? "Mensagem";
  if (tipo === "DOCUMENTO" && arquivoNome) return `📎 ${arquivoNome}`.slice(0, 120);
  return texto ? `${base} · ${texto}`.slice(0, 120) : base;
}

/* ─── O que a tela recebe ────────────────────────────────────────────── */

const SELECT_CONVERSA = {
  id: true,
  setor: true,
  setorManual: true,
  responsavelId: true,
  status: true,
  naoLidas: true,
  ultimaMensagemEm: true,
  ultimaPrevia: true,
  ultimaDirecao: true,
  ultimaDoClienteEm: true,
  etiquetas: true,
  etapa: true,
  criadaEm: true,
  contato: { select: { id: true, waId: true, codigo: true, nome: true, optOut: true, anuncioTitulo: true, anuncioTexto: true, anuncioEm: true } },
  responsavel: { select: { id: true, nome: true, cor: true } },
} satisfies Prisma.ConversaSelect;

type ConversaBruta = Prisma.ConversaGetPayload<{ select: typeof SELECT_CONVERSA }>;

export type ConversaTela = {
  id: string;
  contatoId: string;
  codigo: string;
  nome: string;
  telefone: string;
  setor: Setor | null;
  setorManual: boolean;
  responsavel: { id: string; nome: string; cor: string } | null;
  minha: boolean;
  status: "ABERTA" | "RESOLVIDA";
  naoLidas: number;
  ultimaMensagemEm: string;
  ultimaPrevia: string | null;
  ultimaDirecao: Direcao | null;
  /** quando a janela de 24h da Meta fecha (null = nunca escreveu) */
  janelaAte: string | null;
  optOut: boolean;
  anuncio: { titulo: string | null; texto: string | null; em: string | null } | null;
  etiquetas: string[];
  etapa: string | null;
};

export function paraTela(c: ConversaBruta, s: Pick<Sessao, "id" | "papel">): ConversaTela {
  return {
    id: c.id,
    contatoId: c.contato.id,
    codigo: codigoCliente(c.contato.codigo),
    nome: nomeDeExibicao(c.contato),
    // telefone mascarado na lista pra quem nao e gestao; a conversa aberta pede o completo em /api/conversas/:id
    telefone: telefoneNaLista(c.contato.waId, s.papel),
    setor: c.setor,
    setorManual: c.setorManual,
    responsavel: c.responsavel,
    minha: c.responsavelId === s.id,
    status: c.status,
    naoLidas: c.naoLidas,
    ultimaMensagemEm: c.ultimaMensagemEm.toISOString(),
    ultimaPrevia: c.ultimaPrevia,
    ultimaDirecao: c.ultimaDirecao,
    janelaAte: c.ultimaDoClienteEm ? new Date(c.ultimaDoClienteEm.getTime() + 24 * 3600000).toISOString() : null,
    optOut: c.contato.optOut,
    anuncio: c.contato.anuncioTitulo || c.contato.anuncioTexto ? { titulo: c.contato.anuncioTitulo, texto: c.contato.anuncioTexto, em: c.contato.anuncioEm?.toISOString() ?? null } : null,
    etiquetas: c.etiquetas,
    etapa: c.etapa,
  };
}

export type MensagemTela = {
  id: string;
  conversaId: string;
  direcao: Direcao;
  tipo: TipoMensagem;
  texto: string | null;
  midiaId: string | null;
  midiaMime: string | null;
  midiaTamanho: number | null;
  arquivoNome: string | null;
  status: StatusMensagem;
  erro: string | null;
  autorNome: string | null;
  autorId: string | null;
  respostaA: string | null;
  waId: string | null;
  reacaoCliente: string | null;
  reacaoEquipe: string | null;
  dados: unknown;
  editada: boolean;
  apagada: boolean;
  criadaEm: string;
};

const SELECT_MENSAGEM = {
  id: true,
  conversaId: true,
  direcao: true,
  tipo: true,
  texto: true,
  midiaId: true,
  midia: { select: { mime: true, tamanho: true } },
  arquivoNome: true,
  status: true,
  erro: true,
  autorNome: true,
  autorId: true,
  respostaA: true,
  waId: true,
  reacaoCliente: true,
  reacaoEquipe: true,
  dados: true,
  editada: true,
  apagada: true,
  criadaEm: true,
} satisfies Prisma.MensagemSelect;
type MensagemBruta = Prisma.MensagemGetPayload<{ select: typeof SELECT_MENSAGEM }>;

export function mensagemParaTela(m: MensagemBruta): MensagemTela {
  return {
    ...m,
    midia: undefined,
    midiaMime: m.midia?.mime ?? null,
    midiaTamanho: m.midia?.tamanho ?? null,
    criadaEm: m.criadaEm.toISOString(),
  } as MensagemTela;
}

/* ─── Listar ─────────────────────────────────────────────────────────── */

export type Caixa = "leads" | "minhas" | "setor" | "resolvidas" | "todas";

export async function listarConversas(s: Sessao, caixa: Caixa, busca = ""): Promise<ConversaTela[]> {
  const visivel = whereVisivel(s);
  const porCaixa: Prisma.ConversaWhereInput =
    caixa === "leads"
      ? { responsavelId: null, status: "ABERTA", ultimaMensagemEm: { gte: new Date(Date.now() - 7 * 86400000) } }
      : caixa === "minhas"
        ? { responsavelId: s.id, status: "ABERTA" }
        : caixa === "setor"
          ? { status: "ABERTA", responsavelId: { not: null }, ...(s.setores.length ? { setor: { in: s.setores } } : {}) }
          : caixa === "resolvidas"
            ? { status: "RESOLVIDA" }
            : {};
  const q = busca.trim();
  const porBusca: Prisma.ConversaWhereInput = q
    ? {
        OR: [
          { contato: { nome: { contains: q, mode: "insensitive" } } },
          ...(/^\d{3,}$/.test(q.replace(/\D/g, "")) ? [{ contato: { waId: { contains: q.replace(/\D/g, "") } } }] : []),
          ...(/^vc-?\d+$/i.test(q) ? [{ contato: { codigo: Number(q.replace(/\D/g, "")) } }] : []),
        ],
      }
    : {};
  const rows = await prisma.conversa.findMany({
    where: { AND: [visivel, porCaixa, porBusca] },
    orderBy: { ultimaMensagemEm: "desc" },
    take: 200,
    select: SELECT_CONVERSA,
  });
  // busca por nome/telefone fica na trilha (o que procurou e quantos achou; nunca o resultado)
  if (q.length >= 2) auditar(s.id, "buscou", null, { termo: q.slice(0, 40), achou: rows.length, caixa }).catch(() => {});
  return rows.map((c) => paraTela(c, s));
}

export async function contarCaixas(s: Sessao) {
  const visivel = whereVisivel(s);
  const [leads, minhas, naoLidas, hoje] = await Promise.all([
    prisma.conversa.count({ where: { AND: [visivel, { responsavelId: null, status: "ABERTA", ultimaMensagemEm: { gte: new Date(Date.now() - 7 * 86400000) } }] } }),
    prisma.conversa.count({ where: { responsavelId: s.id, status: "ABERTA" } }),
    prisma.conversa.aggregate({ where: { AND: [visivel, { status: "ABERTA" }] }, _sum: { naoLidas: true } }),
    // 📥 Leads de hoje (o quadro do pé do menu, como no VittaHub): conversa que nasceu hoje no relógio de São Luís
    prisma.conversa.groupBy({ by: ["setor"], where: { AND: [visivel, { criadaEm: { gte: inicioDoDia() } }] }, _count: { _all: true } }),
  ]);
  const leadsHoje = { total: 0, consultas: 0, terapias: 0, semSetor: 0 };
  for (const g of hoje) {
    leadsHoje.total += g._count._all;
    if (g.setor === "CONSULTAS") leadsHoje.consultas += g._count._all;
    else if (g.setor === "TERAPIAS") leadsHoje.terapias += g._count._all;
    else leadsHoje.semSetor += g._count._all;
  }
  return { leads, minhas, naoLidas: naoLidas._sum.naoLidas ?? 0, leadsHoje };
}

export async function abrirConversa(s: Sessao, id: string) {
  const c = await prisma.conversa.findUnique({ where: { id }, select: SELECT_CONVERSA });
  if (!c || !podeVer(s, c)) return null;
  const mensagens = await prisma.mensagem.findMany({ where: { conversaId: id }, orderBy: { criadaEm: "asc" }, take: 500, select: SELECT_MENSAGEM });
  // abriu = leu: zera o contador e manda os tracinhos azuis pro cliente
  if (c.naoLidas > 0) {
    await prisma.conversa.update({ where: { id }, data: { naoLidas: 0 } });
    const ultimaDoCliente = [...mensagens].reverse().find((m) => m.direcao === "ENTRADA" && m.waId);
    if (ultimaDoCliente?.waId) wa.marcarComoLida(ultimaDoCliente.waId).catch(() => {});
    emitir({ tipo: "conversa", conversaId: id, responsavelId: c.responsavelId, setor: c.setor, conversa: { id, naoLidas: 0 } });
  }
  await auditar(s.id, "abriu_conversa", id);
  return {
    conversa: { ...paraTela(c, s), telefone: formatarTelefone(c.contato.waId), naoLidas: 0 },
    mensagens: mensagens.map(mensagemParaTela),
    waId: c.contato.waId,
  };
}

/* ─── Entrada (webhook e simulador) ──────────────────────────────────── */

export type Entrada = {
  waIdContato: string;
  nomePerfil?: string | null;
  waId: string | null;
  tipo: TipoMensagem;
  texto?: string | null;
  midia?: { buf: Buffer; mime: string; nome?: string | null } | null;
  arquivoNome?: string | null;
  dados?: unknown;
  respostaA?: string | null;
  quando?: Date;
  /** mensagem que a clinica mandou pelo app do celular (coexistencia): entra como SAIDA */
  eco?: boolean;
  anuncio?: { id: string | null; titulo: string | null; texto: string | null; url: string | null; tipo?: string | null; ctwaClid: string | null; foto?: { buf: Buffer; mime: string } | null } | null;
};


/** Palavras que dizem a area que o cliente procura (regra fixa, sem IA). */
const RE_TERAPIA = /\b(terapia|fono|fonoaudi|psic[oó]log|psicopedag|psicomotric|terapeuta ocupacional|\bto\b|aba\b|musicoterap|fisioterap|nutri|sess[aã]o|sess[oõ]es)/i;
const RE_CONSULTA = /\b(consulta|pediatr|neuroped|neurologista|psiquiatr|dermato|cl[ií]nico geral|avalia[cç][aã]o neuropsic|neuropsic|m[eé]dic[oa])/i;
export function setorPelaProcura(texto: string | null | undefined): Setor | null {
  if (!texto) return null;
  const t = RE_TERAPIA.test(texto);
  const c = RE_CONSULTA.test(texto);
  if (t && !c) return "TERAPIAS";
  if (c && !t) return "CONSULTAS";
  return null;
}

export async function receberMensagem(e: Entrada) {
  if (e.waId && (await prisma.mensagem.findUnique({ where: { waId: e.waId }, select: { id: true } }))) return null; // reenvio da Meta
  const contato = await prisma.contato.upsert({
    where: { waId: e.waIdContato },
    create: { waId: e.waIdContato, nome: e.nomePerfil || null },
    update: e.nomePerfil ? { nome: e.nomePerfil } : {},
  });
  // nome do perfil nunca passa por cima do que a equipe corrigiu
  if (e.nomePerfil && contato.nomeManual && contato.nome !== e.nomePerfil) {
    await prisma.contato.update({ where: { id: contato.id }, data: { nome: contato.nome } });
  }
  if (e.anuncio && !e.eco) await registrarToque(contato, e);
  const conversa = await prisma.conversa.upsert({
    where: { contatoId: contato.id },
    create: { contatoId: contato.id },
    update: {},
    select: { id: true, responsavelId: true, setor: true, setorManual: true, status: true, naoLidas: true, primeiraRespostaEm: true },
  });

  const quando = e.quando ?? new Date();
  let midiaId: string | null = null;
  if (e.midia) {
    const m = await prisma.midia.create({ data: { mime: e.midia.mime, nome: e.midia.nome ?? e.arquivoNome ?? null, tamanho: e.midia.buf.length, dados: paraBytes(e.midia.buf) }, select: { id: true } });
    midiaId = m.id;
  }
  const direcao: Direcao = e.eco ? "SAIDA" : "ENTRADA";
  const msg = await prisma.mensagem.create({
    data: {
      conversaId: conversa.id,
      direcao,
      tipo: e.tipo,
      texto: e.texto ?? null,
      midiaId,
      arquivoNome: e.arquivoNome ?? null,
      waId: e.waId,
      status: e.eco ? "ENVIADA" : "RECEBIDA",
      autorNome: e.eco ? "Celular da clínica" : null,
      respostaA: e.respostaA ?? null,
      dados: e.dados === undefined ? undefined : (e.dados as Prisma.InputJsonValue),
      criadaEm: quando,
    },
    select: SELECT_MENSAGEM,
  });

  const dados: Prisma.ConversaUpdateInput = {
    ultimaMensagemEm: quando,
    ultimaPrevia: previaDe(e.tipo, e.texto ?? null, e.arquivoNome),
    ultimaDirecao: direcao,
    status: "ABERTA", // cliente escreveu de novo: reabre sozinha
  };
  if (!e.eco) {
    dados.naoLidas = { increment: 1 };
    dados.ultimaDoClienteEm = quando;
    // o setor e o que o cliente procura; a escolha da equipe vence sempre
    if (!conversa.setorManual) {
      const s = setorPelaProcura(e.texto);
      if (s && s !== conversa.setor) dados.setor = s;
    }
  }
  const atualizada = await prisma.conversa.update({ where: { id: conversa.id }, data: dados, select: SELECT_CONVERSA });

  // 🛑 opt-out (regra do VittaHub): a mensagem inteira e o pedido ("parar", "sair", "nao quero receber").
  // "Quero cancelar a consulta" NAO conta. Modelo nunca mais sai; a equipe ainda responde o que ele perguntar.
  if (!e.eco && e.tipo === "TEXTO" && ehPedidoDeParar(e.texto) && !contato.optOut) {
    await prisma.contato.update({ where: { id: contato.id }, data: { optOut: true, optOutEm: new Date() } });
    await registrarBloqueio("OPT_OUT", "o cliente pediu para não receber mensagens da clínica", contato.waId, "cliente");
  }

  const mt = mensagemParaTela(msg);
  emitir({ tipo: "mensagem", conversaId: conversa.id, responsavelId: atualizada.responsavelId, setor: atualizada.setor, mensagem: mt });
  emitir({ tipo: "conversa", conversaId: conversa.id, responsavelId: atualizada.responsavelId, setor: atualizada.setor, conversa: atualizada });
  return mt;
}

/** Status que a Meta manda (entregue, lida, falhou) sobre uma mensagem nossa. */
export async function atualizarStatus(waId: string, status: StatusMensagem, erro?: string | null) {
  const m = await prisma.mensagem.findUnique({ where: { waId }, select: { id: true, status: true, conversaId: true } });
  if (!m) return;
  const ordem: StatusMensagem[] = ["PENDENTE", "ENVIADA", "ENTREGUE", "LIDA"];
  // a Meta pode mandar "lida" antes de "entregue": status nunca anda pra tras
  if (status !== "FALHOU" && ordem.indexOf(status) <= ordem.indexOf(m.status)) return;
  const atual = await prisma.mensagem.update({ where: { id: m.id }, data: { status, erro: erro ?? null }, select: SELECT_MENSAGEM });
  const c = await prisma.conversa.findUnique({ where: { id: m.conversaId }, select: { responsavelId: true, setor: true } });
  emitir({ tipo: "mensagem-atualizada", conversaId: m.conversaId, responsavelId: c?.responsavelId ?? null, setor: c?.setor ?? null, mensagem: mensagemParaTela(atual) });
}

/* ─── Saida (a equipe escrevendo) ─────────────────────────────────────── */

type Alvo = { id: string; responsavelId: string | null; setor: Setor | null; contato: { id: string; waId: string; optOut: boolean }; ultimaDoClienteEm: Date | null; primeiraRespostaEm: Date | null };

async function alvoDe(s: Sessao, conversaId: string): Promise<Alvo> {
  const c = await prisma.conversa.findUnique({
    where: { id: conversaId },
    select: { id: true, responsavelId: true, setor: true, ultimaDoClienteEm: true, primeiraRespostaEm: true, contato: { select: { id: true, waId: true, optOut: true } } },
  });
  if (!c || !podeEscrever(s, c)) throw new Error("Você não pode escrever nesta conversa.");
  return c;
}

/** Quem responde um lead sem dona assume (regra do VittaHub: a fila e da equipe, quem pega fica). */
async function assumirAoResponder(s: Sessao, c: Alvo) {
  const dados: Prisma.ConversaUpdateInput = { status: "ABERTA" };
  if (!c.responsavelId) {
    dados.responsavel = { connect: { id: s.id } };
    dados.assumidaEm = new Date();
    if (!c.setor && s.setores.length === 1) dados.setor = s.setores[0];
  }
  if (!c.primeiraRespostaEm) dados.primeiraRespostaEm = new Date();
  return dados;
}

export type Envio =
  | { tipo: "TEXTO"; texto: string; respostaA?: string | null }
  | { tipo: "NOTA"; texto: string }
  | { tipo: "IMAGEM" | "AUDIO" | "VIDEO" | "DOCUMENTO"; buf: Buffer; mime: string; nome: string; legenda?: string | null; respostaA?: string | null }
  | { tipo: "MODELO"; nome: string; parametros: string[] };

const TIPO_META: Record<"IMAGEM" | "AUDIO" | "VIDEO" | "DOCUMENTO", wa.TipoMidiaMeta> = { IMAGEM: "image", AUDIO: "audio", VIDEO: "video", DOCUMENTO: "document" };

/**
 * A equipe manda uma mensagem. A linha nasce PENDENTE, aparece na tela na
 * hora, e vira ENVIADA ou FALHOU quando a Meta responde. Fora da janela de
 * 24h so modelo sai (a Meta recusa o resto, e a tela avisa antes).
 */
export async function enviarMensagem(s: Sessao, conversaId: string, e: Envio): Promise<MensagemTela> {
  const c = await alvoDe(s, conversaId);
  const janelaAberta = !!c.ultimaDoClienteEm && Date.now() - c.ultimaDoClienteEm.getTime() < 24 * 3600000;

  if (e.tipo === "NOTA") {
    const msg = await prisma.mensagem.create({
      data: { conversaId, direcao: "SAIDA", tipo: "NOTA", texto: e.texto, status: "ENVIADA", autorId: s.id, autorNome: s.nome },
      select: SELECT_MENSAGEM,
    });
    const mt = mensagemParaTela(msg);
    emitir({ tipo: "mensagem", conversaId, responsavelId: c.responsavelId, setor: c.setor, mensagem: mt });
    return mt;
  }

  let midiaId: string | null = null;
  let texto: string | null = null;
  let arquivoNome: string | null = null;
  let pronta: wa.MidiaPronta | null = null;
  let modelo: wa.ModeloMeta | null = null;
  let dados: Prisma.InputJsonValue | undefined;

  if (e.tipo === "TEXTO") {
    texto = e.texto.trim();
    if (!texto) throw new Error("Mensagem vazia.");
    // o cartão oficial de agendamento fica marcado (data, hora, serviço), pra achar o último que circulou
    const cartao = lerCartao(texto);
    if (cartao) {
      dados = { cartao: { tipo: cartao.tipo, data: cartao.data, hora: cartao.hora, servico: cartao.servico, paciente: cartao.paciente } } as Prisma.InputJsonValue;
      auditar(s.id, "enviou_cartao", conversaId, { tipo: cartao.tipo, data: cartao.data, hora: cartao.hora }).catch(() => {});
    }
  } else if (e.tipo === "MODELO") {
    modelo = (await wa.listarModelos()).find((m) => m.nome === e.nome) ?? null;
    if (!modelo) throw new Error("Esse modelo não está aprovado na Meta.");
    if (!categoriaPermitida(modelo.categoria)) throw new Error("Só sai modelo de UTILIDADE (aviso de atendimento). Modelo de marketing não sai pelo VittaConsult.");
    // 🛡️ modelo e a clinica PUXANDO conversa: passa pelas travas contra banimento (lib/travas.ts)
    const t = await podeIniciar(c.contato, { texto: e.parametros.join(" \n "), origem: `modelo ${modelo.nome}`, usuarioId: s.id });
    if (!t.ok) throw new Error(`Não saiu: ${t.motivo}.`);
    texto = wa.textoDoModelo(modelo, e.parametros);
    dados = { modelo: modelo.nome, parametros: e.parametros };
  } else {
    // o arquivo e preparado ANTES de gravar: o que fica na conversa e o que o cliente recebeu
    pronta = await wa.prepararMidia(TIPO_META[e.tipo], e.buf, e.mime, e.nome);
    const m = await prisma.midia.create({ data: { mime: pronta.mime, nome: pronta.nome, tamanho: pronta.buf.length, dados: paraBytes(pronta.buf) }, select: { id: true } });
    midiaId = m.id;
    texto = e.legenda?.trim() || null;
    arquivoNome = e.tipo === "DOCUMENTO" ? pronta.nome : null;
  }

  const tipo = e.tipo as TipoMensagem;
  const respostaA = "respostaA" in e ? (e.respostaA ?? null) : null;
  const msg = await prisma.mensagem.create({
    data: { conversaId, direcao: "SAIDA", tipo, texto, midiaId, arquivoNome, status: "PENDENTE", autorId: s.id, autorNome: s.nome, respostaA, dados },
    select: SELECT_MENSAGEM,
  });
  const atualizada = await prisma.conversa.update({
    where: { id: conversaId },
    data: { ...(await assumirAoResponder(s, c)), ultimaMensagemEm: new Date(), ultimaPrevia: previaDe(tipo, texto, arquivoNome), ultimaDirecao: "SAIDA" },
    select: SELECT_CONVERSA,
  });
  let mt = mensagemParaTela(msg);
  emitir({ tipo: "mensagem", conversaId, responsavelId: atualizada.responsavelId, setor: atualizada.setor, mensagem: mt });
  emitir({ tipo: "conversa", conversaId, responsavelId: atualizada.responsavelId, setor: atualizada.setor, conversa: atualizada });
  await auditar(s.id, "enviou_mensagem", conversaId, { tipo });

  // a Meta responde depois: a tela ja mostra o balao e o status chega pelo tempo real
  const para = c.contato.waId;
  let r: wa.ResultadoEnvio;
  if (!janelaAberta && tipo !== "MODELO") {
    r = { ok: false, erro: "Passaram 24h desde a última mensagem do cliente. Fora dessa janela só sai um modelo aprovado pela Meta.", codigo: 131047 };
  } else if (modelo) r = await wa.enviarModelo(para, modelo, (e as { parametros: string[] }).parametros);
  else if (pronta) r = await wa.enviarMidia(para, TIPO_META[e.tipo as "IMAGEM"], pronta, { legenda: texto, respostaA });
  else r = await wa.enviarTexto(para, texto!, respostaA);

  const salvo = await prisma.mensagem.update({
    where: { id: msg.id },
    data: r.ok ? { status: "ENVIADA", waId: r.waId ?? undefined, erro: null } : { status: "FALHOU", erro: r.erro },
    select: SELECT_MENSAGEM,
  });
  mt = mensagemParaTela(salvo);
  emitir({ tipo: "mensagem-atualizada", conversaId, responsavelId: atualizada.responsavelId, setor: atualizada.setor, mensagem: mt });
  return mt;
}

/** O 🔁 Reenviar: manda a MESMA linha de novo (nao cria outro balao). */
export async function reenviar(s: Sessao, mensagemId: string): Promise<MensagemTela> {
  const m = await prisma.mensagem.findUnique({ where: { id: mensagemId }, select: { ...SELECT_MENSAGEM, midia: { select: { mime: true, tamanho: true, dados: true, nome: true } } } });
  if (!m || m.direcao !== "SAIDA") throw new Error("Mensagem não encontrada.");
  if (m.status !== "FALHOU") throw new Error("Essa mensagem já saiu.");
  const c = await alvoDe(s, m.conversaId);
  const janelaAberta = !!c.ultimaDoClienteEm && Date.now() - c.ultimaDoClienteEm.getTime() < 24 * 3600000;
  let r: wa.ResultadoEnvio;
  if (!janelaAberta && m.tipo !== "MODELO") r = { ok: false, erro: "Passaram 24h desde a última mensagem do cliente. Fora dessa janela só sai um modelo aprovado pela Meta.", codigo: 131047 };
  else if (m.tipo === "TEXTO") r = await wa.enviarTexto(c.contato.waId, m.texto ?? "", m.respostaA);
  else if (m.tipo === "MODELO") {
    const d = m.dados as { modelo: string; parametros: string[] } | null;
    const modelo = d ? (await wa.listarModelos()).find((x) => x.nome === d.modelo) : null;
    const t = modelo ? await podeIniciar(c.contato, { texto: d!.parametros.join(" \n "), origem: `reenvio ${modelo.nome}`, usuarioId: s.id }) : null;
    if (!modelo || !categoriaPermitida(modelo.categoria)) r = { ok: false, erro: "Modelo não encontrado ou não é de utilidade.", codigo: null };
    else if (t && !t.ok) throw new Error(`Não saiu: ${t.motivo}.`);
    else r = await wa.enviarModelo(c.contato.waId, modelo, d!.parametros);
  } else if (m.midia) {
    const tipo = TIPO_META[m.tipo as "IMAGEM"];
    r = await wa.enviarMidia(c.contato.waId, tipo, { buf: Buffer.from(m.midia.dados), mime: m.midia.mime, nome: m.midia.nome ?? "arquivo" }, { legenda: m.texto, respostaA: m.respostaA });
  } else r = { ok: false, erro: "Sem conteúdo pra reenviar.", codigo: null };
  const salvo = await prisma.mensagem.update({
    where: { id: m.id },
    data: r.ok ? { status: "ENVIADA", waId: r.waId ?? undefined, erro: null } : { status: "FALHOU", erro: r.erro },
    select: SELECT_MENSAGEM,
  });
  const mt = mensagemParaTela(salvo);
  emitir({ tipo: "mensagem-atualizada", conversaId: m.conversaId, responsavelId: c.responsavelId, setor: c.setor, mensagem: mt });
  return mt;
}

/* ─── Gerir ──────────────────────────────────────────────────────────── */

async function gerivel(s: Sessao, conversaId: string) {
  const c = await prisma.conversa.findUnique({ where: { id: conversaId }, select: { id: true, responsavelId: true, setor: true } });
  if (!c || !podeGerir(s, c)) throw new Error("Você não pode mexer nesta conversa.");
  return c;
}

async function notaDoSistema(conversaId: string, texto: string, responsavelId: string | null, setor: Setor | null) {
  const msg = await prisma.mensagem.create({ data: { conversaId, direcao: "SAIDA", tipo: "SISTEMA", texto, status: "ENVIADA" }, select: SELECT_MENSAGEM });
  emitir({ tipo: "mensagem", conversaId, responsavelId, setor, mensagem: mensagemParaTela(msg) });
}

async function avisarConversa(conversaId: string) {
  const c = await prisma.conversa.findUnique({ where: { id: conversaId }, select: SELECT_CONVERSA });
  if (c) emitir({ tipo: "conversa", conversaId, responsavelId: c.responsavelId, setor: c.setor, conversa: c });
  return c;
}

/** Pegar um lead da fila pra minha carteira. */
export async function assumir(s: Sessao, conversaId: string) {
  const c = await prisma.conversa.findUnique({ where: { id: conversaId }, select: { id: true, responsavelId: true, setor: true } });
  if (!c || !podeVer(s, c)) throw new Error("Conversa não encontrada.");
  if (c.responsavelId && c.responsavelId !== s.id && !podeGerir(s, c)) throw new Error("Essa conversa já tem dona.");
  await prisma.conversa.update({ where: { id: conversaId }, data: { responsavelId: s.id, assumidaEm: new Date(), ...(!c.setor && s.setores.length === 1 ? { setor: s.setores[0] } : {}) } });
  await notaDoSistema(conversaId, `${s.nome} assumiu o atendimento`, s.id, c.setor);
  await auditar(s.id, "assumiu_conversa", conversaId);
  return avisarConversa(conversaId);
}

/** Passar pra outra pessoa; o recado vira nota interna, nunca vai ao cliente. */
export async function transferir(s: Sessao, conversaId: string, paraId: string | null, recado?: string | null) {
  const c = await gerivel(s, conversaId);
  const para = paraId ? await prisma.usuario.findUnique({ where: { id: paraId }, select: { id: true, nome: true, ativo: true, setores: true } }) : null;
  if (paraId && (!para || !para.ativo)) throw new Error("Pessoa não encontrada.");
  await prisma.conversa.update({ where: { id: conversaId }, data: { responsavelId: para?.id ?? null, assumidaEm: para ? new Date() : null } });
  const texto = para ? `${s.nome} transferiu o atendimento para ${para.nome}` : `${s.nome} devolveu o atendimento para a fila de leads`;
  await notaDoSistema(conversaId, texto + (cabe(recado, "recado") ? `\n📌 Recado: ${cabe(recado, "recado")}` : ""), para?.id ?? null, c.setor);
  await auditar(s.id, "transferiu_conversa", conversaId, { para: para?.id ?? null });
  return avisarConversa(conversaId);
}

export async function mudarSetor(s: Sessao, conversaId: string, setor: Setor | null) {
  await gerivel(s, conversaId);
  await prisma.conversa.update({ where: { id: conversaId }, data: { setor, setorManual: !!setor } });
  await auditar(s.id, "mudou_setor", conversaId, { setor });
  return avisarConversa(conversaId);
}

export async function resolver(s: Sessao, conversaId: string, resolvida: boolean) {
  const c = await gerivel(s, conversaId);
  await prisma.conversa.update({ where: { id: conversaId }, data: { status: resolvida ? "RESOLVIDA" : "ABERTA" } });
  if (resolvida) await notaDoSistema(conversaId, `${s.nome} marcou como resolvida`, c.responsavelId, c.setor);
  await auditar(s.id, resolvida ? "resolveu_conversa" : "reabriu_conversa", conversaId);
  return avisarConversa(conversaId);
}

export async function renomearContato(s: Sessao, conversaId: string, nome: string) {
  const c = await gerivel(s, conversaId);
  const conv = await prisma.conversa.findUnique({ where: { id: c.id }, select: { contatoId: true } });
  await prisma.contato.update({ where: { id: conv!.contatoId }, data: { nome: cabe(nome, "nome") || null, nomeManual: !!cabe(nome, "nome") } });
  await auditar(s.id, "renomeou_contato", conversaId);
  return avisarConversa(conversaId);
}

export async function reagir(s: Sessao, mensagemId: string, emoji: string) {
  const m = await prisma.mensagem.findUnique({ where: { id: mensagemId }, select: { id: true, conversaId: true, waId: true, reacaoEquipe: true } });
  if (!m) throw new Error("Mensagem não encontrada.");
  const c = await alvoDe(s, m.conversaId);
  const nova = m.reacaoEquipe === emoji ? "" : emoji;
  if (m.waId) await wa.enviarReacao(c.contato.waId, m.waId, nova);
  const salvo = await prisma.mensagem.update({ where: { id: m.id }, data: { reacaoEquipe: nova || null }, select: SELECT_MENSAGEM });
  emitir({ tipo: "mensagem-atualizada", conversaId: m.conversaId, responsavelId: c.responsavelId, setor: c.setor, mensagem: mensagemParaTela(salvo) });
}

export const selecaoConversa = SELECT_CONVERSA;

/** 🚫 "Não é potencial" / voltar pra lista: a régua automática não traz de volta quem a equipe tirou. */
export async function marcarPotencial(s: Sessao, id: string, fora: boolean) {
  const c = await prisma.conversa.findUnique({ where: { id }, select: { id: true, responsavelId: true, setor: true } });
  if (!c || !podeVer(s, c)) throw new Error("Conversa não encontrada.");
  const r = await prisma.conversa.update({ where: { id }, data: { potencialFora: fora }, select: SELECT_CONVERSA });
  await auditar(s.id, fora ? "tirou_potencial" : "voltou_potencial", id);
  return r;
}

/** 🧭 A etapa do funil (lib/etapas.ts): só quem gere a conversa; nada vai pro cliente. */
export async function mudarEtapa(s: Sessao, conversaId: string, etapa: string | null) {
  const c = await gerivel(s, conversaId);
  if (etapa !== null && !ehEtapa(etapa)) throw new Error("Etapa desconhecida.");
  const r = await prisma.conversa.update({ where: { id: c.id }, data: { etapa }, select: SELECT_CONVERSA });
  await auditar(s.id, "mudou_etapa", conversaId, { etapa });
  emitir({ tipo: "conversa", conversaId, responsavelId: r.responsavelId, setor: r.setor, conversa: { id: conversaId } });
  return r;
}
