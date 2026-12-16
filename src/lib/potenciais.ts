import "server-only";
import { prisma } from "./prisma";
import type { Sessao } from "./auth";
import { whereVisivel, codigoCliente, nomeDeExibicao } from "./permissoes";
import type { Setor } from "@/generated/prisma/enums";

/**
 * 🎯 CLIENTES EM POTENCIAL: quem procurou consulta ou terapia e ainda nao
 * fechou, pra equipe voltar a chamar. REGRA FIXA, sem IA (a IA nao fala com
 * cliente e nao decide por ninguem), na mesma linha dos Potenciais de
 * Consultas e Terapias do VittaHub:
 *
 *   entra  quem escreveu pra clinica (conversa com mensagem do cliente), menos
 *          grupo/opt-out/"nao e potencial" e quem JA FECHOU plano terapeutico
 *          (paciente do VittaMed, pelo telefone, com plano ativo).
 *   sinais 🆘 ninguem respondeu (a clinica nunca escreveu),
 *          ⏳ esperando resposta (o cliente falou por ultimo),
 *          🧊 parou (a clinica falou por ultimo ha 2 a 60 dias e nada aconteceu),
 *          📅 tem atendimento marcado no VittaMed,
 *          🩺 ja fez consulta/sessao e nao fechou plano (oferecer o plano),
 *          🔥 quente (falou ha ate 7 dias) · 🌤️ morno (ate 30) · ❄️ frio.
 *   ordem  do mais novo ao mais antigo (ultima conversa), pedido do dono.
 *
 * Mesma regua de quem ve (`whereVisivel`): atendente ve a fila e a propria
 * carteira, supervisora o setor, gestao tudo. Nunca telefone na lista.
 */
export type Potencial = {
  id: string;
  codigo: string;
  nome: string;
  setor: Setor | null;
  responsavel: { id: string; nome: string; cor: string } | null;
  minha: boolean;
  semDona: boolean;
  ultimaEm: string;
  ultimaDirecao: "ENTRADA" | "SAIDA" | null;
  pediu: string | null;
  temperatura: "quente" | "morno" | "frio";
  semResposta: boolean;
  esperando: boolean;
  parou: boolean;
  agendado: { dia: string; hora: string; nomeTipo: string } | null;
  fezConsulta: boolean;
  paciente: string | null;
  naoLidas: number;
  resolvida: boolean;
};

export type ListaPotenciais = {
  itens: Potencial[];
  fechados: { id: string; codigo: string; nome: string; paciente: string; plano: string }[];
  totais: { todos: number; semResposta: number; esperando: number; parou: number; agendados: number; fezConsulta: number; semDona: number; minhas: number; quentes: number; fechados: number; tirados: number };
  tirados: Potencial[];
  geradoEm: string;
};

const DIA = 86400000;
/** Numeros longos viram ••• (o trecho aparece na lista, e telefone/CPF nao). */
const semNumeros = (t: string) => t.replace(/\d[\d .()-]{6,}\d/g, "•••").replace(/\s+/g, " ").trim().slice(0, 160);
const diaStr = (d: Date) => d.toISOString().slice(0, 10);

export async function listarPotenciais(s: Sessao, { comTirados = false } = {}): Promise<ListaPotenciais> {
  const agora = Date.now();
  const hoje = diaStr(new Date(agora - 3 * 3600000));
  const conversas = await prisma.conversa.findMany({
    where: { AND: [whereVisivel(s), { ultimaDoClienteEm: { not: null } }, { contato: { optOut: false } }] },
    orderBy: { ultimaMensagemEm: "desc" },
    take: 600,
    select: {
      id: true, setor: true, responsavelId: true, status: true, naoLidas: true, ultimaMensagemEm: true, ultimaDirecao: true, ultimaDoClienteEm: true, primeiraRespostaEm: true, potencialFora: true,
      contato: { select: { waId: true, codigo: true, nome: true, nomeManual: true } },
      responsavel: { select: { id: true, nome: true, cor: true } },
    },
  });
  if (!conversas.length) return { itens: [], fechados: [], totais: vazios(), tirados: [], geradoEm: new Date().toISOString() };
  const ids = conversas.map((c) => c.id);

  // o que o cliente pediu: a ultima mensagem de TEXTO dele em cada conversa (uma consulta so)
  const ultimas = await prisma.mensagem.findMany({
    where: { conversaId: { in: ids }, direcao: "ENTRADA", tipo: "TEXTO", apagada: false },
    orderBy: [{ conversaId: "asc" }, { criadaEm: "desc" }],
    distinct: ["conversaId"],
    select: { conversaId: true, texto: true },
  });
  const pediuPor = new Map(ultimas.map((m) => [m.conversaId, m.texto]));
  // a clinica ja escreveu? (nota interna nao conta)
  const respondidas = await prisma.mensagem.groupBy({ by: ["conversaId"], where: { conversaId: { in: ids }, direcao: "SAIDA", tipo: { not: "NOTA" } }, _count: { _all: true } });
  const respondeu = new Set(respondidas.map((r) => r.conversaId));

  // a familia do VittaMed, pelos 8 ultimos digitos: plano ativo = ja fechou; atendimento = agendado / ja fez
  const fins = [...new Set(conversas.map((c) => c.contato.waId.slice(-8)))];
  const pacientes = await prisma.paciente.findMany({
    where: { ativo: true, OR: [{ telefone: { in: fins.map((f) => f) } }, ...fins.map((f) => ({ telefone: { endsWith: f } })), ...fins.map((f) => ({ telefonePaciente: { endsWith: f } }))] },
    select: {
      id: true, nome: true, telefone: true, telefonePaciente: true,
      planos: { where: { status: "ativo" }, select: { titulo: true }, take: 1 },
      atendimentos: { select: { dia: true, hora: true, nomeTipo: true, status: true, presenca: true }, orderBy: [{ dia: "asc" }, { hora: "asc" }] },
    },
  });
  const porFim = new Map<string, typeof pacientes>();
  for (const p of pacientes) {
    for (const t of [p.telefone, p.telefonePaciente]) {
      const f = (t ?? "").slice(-8);
      if (f.length === 8) porFim.set(f, [...(porFim.get(f) ?? []), p]);
    }
  }

  const itens: Potencial[] = [];
  const tirados: Potencial[] = [];
  const fechados: ListaPotenciais["fechados"] = [];
  for (const c of conversas) {
    const fam = porFim.get(c.contato.waId.slice(-8)) ?? [];
    const nome = nomeDeExibicao(c.contato);
    const comPlano = fam.find((p) => p.planos.length);
    if (comPlano) {
      fechados.push({ id: c.id, codigo: codigoCliente(c.contato.codigo), nome, paciente: comPlano.nome, plano: comPlano.planos[0].titulo });
      continue;
    }
    const ats = fam.flatMap((p) => p.atendimentos.map((a) => ({ ...a, paciente: p.nome })));
    const prox = ats.find((a) => diaStr(a.dia) >= hoje && !["cancelado", "faltou", "finalizado"].includes(a.status));
    const fez = ats.some((a) => a.presenca === "presente" || a.status === "finalizado");
    const dias = (agora - c.ultimaMensagemEm.getTime()) / DIA;
    const esperando = c.ultimaDirecao === "ENTRADA";
    const item: Potencial = {
      id: c.id,
      codigo: codigoCliente(c.contato.codigo),
      nome,
      setor: c.setor,
      responsavel: c.responsavel,
      minha: c.responsavelId === s.id,
      semDona: !c.responsavelId,
      ultimaEm: c.ultimaMensagemEm.toISOString(),
      ultimaDirecao: c.ultimaDirecao,
      pediu: pediuPor.get(c.id) ? semNumeros(pediuPor.get(c.id)!) : null,
      temperatura: dias <= 7 ? "quente" : dias <= 30 ? "morno" : "frio",
      semResposta: !respondeu.has(c.id),
      esperando,
      parou: !esperando && dias >= 2 && dias <= 60 && !prox,
      agendado: prox ? { dia: diaStr(prox.dia), hora: prox.hora, nomeTipo: prox.nomeTipo } : null,
      fezConsulta: fez,
      paciente: fam[0]?.nome ?? null,
      naoLidas: c.naoLidas,
      resolvida: c.status === "RESOLVIDA",
    };
    if (c.potencialFora) tirados.push(item);
    else itens.push(item);
  }
  // 🆘 quem ninguem respondeu vai pro topo (ordem do dono no VittaHub, 04/12); o resto segue do mais novo ao mais antigo
  itens.sort((a, b) => Number(b.semResposta) - Number(a.semResposta) || b.ultimaEm.localeCompare(a.ultimaEm));
  const totais = {
    todos: itens.length,
    semResposta: itens.filter((i) => i.semResposta).length,
    esperando: itens.filter((i) => i.esperando && !i.semResposta).length,
    parou: itens.filter((i) => i.parou).length,
    agendados: itens.filter((i) => i.agendado).length,
    fezConsulta: itens.filter((i) => i.fezConsulta).length,
    semDona: itens.filter((i) => i.semDona).length,
    minhas: itens.filter((i) => i.minha).length,
    quentes: itens.filter((i) => i.temperatura === "quente").length,
    fechados: fechados.length,
    tirados: tirados.length,
  };
  return { itens, fechados, totais, tirados: comTirados ? tirados : [], geradoEm: new Date().toISOString() };
}

const vazios = (): ListaPotenciais["totais"] => ({ todos: 0, semResposta: 0, esperando: 0, parou: 0, agendados: 0, fezConsulta: 0, semDona: 0, minhas: 0, quentes: 0, fechados: 0, tirados: 0 });

export { fraseRetomada } from "./potenciais-frase";
