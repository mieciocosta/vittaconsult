import "server-only";
import { prisma } from "./prisma";
import { hojeISO, inicioDoDia } from "./datas";
import { codigoCliente, nomeDeExibicao } from "./permissoes";

/**
 * 🔎 A LEITURA rica da trilha (16/12; a gravacao esta em lib/auditoria.ts).
 * Calculada na hora, por cima do que ja esta gravado: cada passo ganha uma
 * frase em portugues, o CONTEXTO da conversa (cliente, codigo, setor, dona),
 * a LIGACAO da pessoa com aquela conversa (dona, lead da fila, conversa de
 * colega = alerta), a midia que ela abriu (pra direcao ver a imagem/ouvir),
 * o tempo ate o passo seguinte, a internet (da clinica = 3+ pessoas em 60
 * dias) e o aparelho. So a direcao le. Nunca texto de mensagem nem telefone.
 */
export const ROTULOS: Record<string, string> = {
  login: "entrou no VittaHub Terapias e Consultas",
  logout: "saiu",
  login_falhou: "tentou entrar e errou a senha",
  senha_trocada: "trocou a própria senha",
  abriu_conversa: "abriu a conversa",
  enviou_mensagem: "enviou uma mensagem",
  enviou_cartao: "enviou o cartão de agendamento",
  abriu_midia: "abriu uma mídia da conversa",
  abriu_arte: "abriu a arte de um anúncio",
  buscou: "pesquisou na lista",
  assumiu_conversa: "assumiu a conversa",
  transferiu_conversa: "transferiu a conversa",
  resolveu_conversa: "marcou a conversa como resolvida",
  reabriu_conversa: "reabriu a conversa",
  mudou_setor: "mudou o setor da conversa",
  renomeou_contato: "corrigiu o nome do cliente",
  mudou_etapa: "mudou a etapa do funil",
  tirou_potencial: "tirou dos Clientes em Potencial",
  voltou_potencial: "devolveu aos Clientes em Potencial",
  abriu_potenciais: "abriu os Clientes em Potencial",
  abriu_pacientes: "abriu a tela Pacientes",
  abriu_anuncios: "abriu Anúncios vs Leads",
  abriu_ficha_vittamed: "abriu a ficha no VittaMed",
  abriu_auditoria: "abriu a Auditoria",
  sincronizou_vittamed: "sincronizou com o VittaMed",
  criou_usuario: "criou um acesso na equipe",
  desativou_usuario: "desligou um acesso",
  reativou_usuario: "religou um acesso",
  senha_provisoria: "gerou senha provisória",
  mudou_cadastro: "mudou um cadastro",
  salvou_resposta: "salvou uma resposta pronta",
  apagou_resposta: "apagou uma resposta pronta",
};
/** O que e VER (passivo) e o que e FAZER (muda algo): o filtro da tela. */
const VER = new Set(["abriu_conversa", "abriu_midia", "abriu_arte", "buscou", "abriu_potenciais", "abriu_pacientes", "abriu_anuncios", "abriu_ficha_vittamed", "abriu_auditoria", "login", "logout"]);

export type Passo = {
  id: string;
  quando: string;
  acao: string;
  resumo: string;
  tipo: "viu" | "fez" | "alerta";
  conversa: { id: string; cliente: string; codigo: string; setor: string | null; dona: string | null; ligacao: "dona" | "fila" | "setor" | "gestao" | "colega" } | null;
  midia: { id: string; mime: string } | null;
  detalhes: Record<string, unknown> | null;
  ateProximoS: number | null;
  ip: string | null;
  internet: "clinica" | "fora" | null;
  aparelho: string | null;
};

export type DiaDaPessoa = {
  pessoa: { id: string; nome: string; papel: string; setores: string[]; cor: string; ativo: boolean };
  dia: string;
  resumo: { passos: number; conversasAbertas: number; conversasDeColega: number; mensagens: number; midias: number; buscas: number; fichas: number; primeiro: string | null; ultimo: string | null; internets: number; aparelhos: string[]; varredura: boolean; horasAtivas: number };
  passos: Passo[];
};

const fmtH = (d: Date) => new Date(d.getTime() - 3 * 3600000).toISOString().slice(11, 16);

export async function diaDaPessoa(usuarioId: string, dia = hojeISO()): Promise<DiaDaPessoa | null> {
  const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true, nome: true, papel: true, setores: true, cor: true, ativo: true } });
  if (!u) return null;
  const de = inicioDoDia(dia);
  const ate = new Date(de.getTime() + 86400000);
  const linhas = await prisma.auditoria.findMany({ where: { usuarioId, criadoEm: { gte: de, lt: ate } }, orderBy: { criadoEm: "asc" }, take: 3000 });

  // contexto das conversas tocadas (uma consulta so)
  const convIds = [...new Set(linhas.map((l) => l.alvo).filter((a): a is string => !!a && /^c[a-z0-9]{20,}$/.test(a)))];
  const conversas = convIds.length
    ? await prisma.conversa.findMany({ where: { id: { in: convIds } }, select: { id: true, setor: true, responsavelId: true, responsavel: { select: { nome: true } }, contato: { select: { codigo: true, nome: true, waId: true } } } })
    : [];
  const porConv = new Map(conversas.map((c) => [c.id, c]));

  // internet da clinica = IP que 3+ pessoas diferentes usaram nos ultimos 60 dias
  const ips = [...new Set(linhas.map((l) => l.ip).filter((x): x is string => !!x))];
  const usoIps = ips.length
    ? await prisma.auditoria.groupBy({ by: ["ip", "usuarioId"], where: { ip: { in: ips }, usuarioId: { not: null }, criadoEm: { gte: new Date(Date.now() - 60 * 86400000) } } })
    : [];
  const pessoasPorIp = new Map<string, number>();
  for (const g of usoIps) if (g.ip) pessoasPorIp.set(g.ip, (pessoasPorIp.get(g.ip) ?? 0) + 1);

  const veTudo = u.papel === "MASTER" || u.papel === "GESTAO";
  const passos: Passo[] = linhas.map((l, i) => {
    const d = (l.detalhes ?? null) as Record<string, unknown> | null;
    const c = l.alvo ? porConv.get(l.alvo) : undefined;
    let conversa: Passo["conversa"] = null;
    let tipo: Passo["tipo"] = VER.has(l.acao) ? "viu" : "fez";
    if (c) {
      const ligacao: NonNullable<Passo["conversa"]>["ligacao"] = c.responsavelId === u.id ? "dona" : !c.responsavelId ? "fila" : veTudo ? "gestao" : u.papel === "SUPERVISAO" && c.setor && u.setores.includes(c.setor) ? "setor" : "colega";
      if (ligacao === "colega") tipo = "alerta";
      conversa = { id: c.id, cliente: nomeDeExibicao(c.contato), codigo: codigoCliente(c.contato.codigo), setor: c.setor, dona: c.responsavel?.nome ?? null, ligacao };
    }
    const base = ROTULOS[l.acao] ?? l.acao.replace(/_/g, " ");
    let resumo = base;
    if (conversa) resumo += ` de ${conversa.cliente} (${conversa.codigo})`;
    if (l.acao === "buscou" && d?.termo) resumo = `pesquisou "${String(d.termo)}" (${d.achou ?? 0} resultados)`;
    if (l.acao === "enviou_mensagem" && d?.tipo) resumo = `enviou ${({ TEXTO: "um texto", AUDIO: "um áudio", IMAGEM: "uma foto", VIDEO: "um vídeo", DOCUMENTO: "um documento", NOTA: "uma nota interna", MODELO: "um modelo aprovado" } as Record<string, string>)[String(d.tipo)] ?? "uma mensagem"}${conversa ? ` para ${conversa.cliente} (${conversa.codigo})` : ""}`;
    if (l.acao === "abriu_midia" && d?.tipo) resumo = `abriu ${({ image: "uma foto", audio: "um áudio", video: "um vídeo", application: "um documento" } as Record<string, string>)[String(d.tipo)] ?? "uma mídia"}${conversa ? ` da conversa de ${conversa.cliente} (${conversa.codigo})` : ""}`;
    if (l.acao === "enviou_cartao" && d?.data) resumo += ` (${String(d.data).split("-").reverse().join("/")} ${d.hora ?? ""})`;
    if (l.acao === "transferiu_conversa") resumo += d?.para ? "" : " de volta pra fila";
    if (l.acao === "mudou_setor") resumo += d?.setor ? ` para ${d.setor === "TERAPIAS" ? "Terapias" : "Consultas"}` : " (sem setor)";
    if (tipo === "alerta") resumo += ` · ⚠️ conversa de ${conversa?.dona ?? "colega"}, não é dela`;
    const prox = linhas[i + 1];
    return {
      id: l.id,
      quando: l.criadoEm.toISOString(),
      acao: l.acao,
      resumo,
      tipo,
      conversa,
      midia: (l.acao === "abriu_midia" || l.acao === "abriu_arte") && d?.midiaId ? { id: String(d.midiaId), mime: String(d.mime ?? "") } : null,
      detalhes: d,
      ateProximoS: prox ? Math.round((prox.criadoEm.getTime() - l.criadoEm.getTime()) / 1000) : null,
      ip: l.ip,
      internet: l.ip ? ((pessoasPorIp.get(l.ip) ?? 0) >= 3 ? "clinica" : "fora") : null,
      aparelho: l.aparelho,
    };
  });

  const abertas = passos.filter((p) => p.acao === "abriu_conversa");
  // varredura: 40+ conversas diferentes abertas em 10 min (anti-furto de clientes, regra do VittaHub)
  let varredura = false;
  for (let i = 0; i < abertas.length; i++) {
    const t0 = new Date(abertas[i].quando).getTime();
    const janela = new Set(abertas.filter((p) => { const t = new Date(p.quando).getTime(); return t >= t0 && t < t0 + 600000; }).map((p) => p.conversa?.id ?? p.id));
    if (janela.size >= 40) { varredura = true; break; }
  }
  const horas = new Set(passos.map((p) => fmtH(new Date(p.quando)).slice(0, 2)));
  return {
    pessoa: u,
    dia,
    resumo: {
      passos: passos.length,
      conversasAbertas: new Set(abertas.map((p) => p.conversa?.id ?? p.id)).size,
      conversasDeColega: passos.filter((p) => p.tipo === "alerta").length,
      mensagens: passos.filter((p) => p.acao === "enviou_mensagem" || p.acao === "enviou_cartao").length,
      midias: passos.filter((p) => p.acao === "abriu_midia").length,
      buscas: passos.filter((p) => p.acao === "buscou").length,
      fichas: passos.filter((p) => p.acao === "abriu_ficha_vittamed").length,
      primeiro: passos[0] ? fmtH(new Date(passos[0].quando)) : null,
      ultimo: passos.length ? fmtH(new Date(passos[passos.length - 1].quando)) : null,
      internets: new Set(passos.map((p) => p.ip).filter(Boolean)).size,
      aparelhos: [...new Set(passos.map((p) => p.aparelho).filter((x): x is string => !!x))],
      varredura,
      horasAtivas: horas.size,
    },
    passos,
  };
}

/** O painel de todo mundo: ultimo passo de cada pessoa e os numeros do dia (sem o texto dos passos). */
export async function panoramaDoDia(dia = hojeISO()) {
  const de = inicioDoDia(dia);
  const ate = new Date(de.getTime() + 86400000);
  const [pessoas, grupos, ultimos] = await Promise.all([
    prisma.usuario.findMany({ select: { id: true, nome: true, papel: true, cor: true, ativo: true }, orderBy: [{ ativo: "desc" }, { nome: "asc" }] }),
    prisma.auditoria.groupBy({ by: ["usuarioId", "acao"], where: { criadoEm: { gte: de, lt: ate }, usuarioId: { not: null } }, _count: { _all: true } }),
    prisma.auditoria.findMany({ where: { usuarioId: { not: null } }, orderBy: { criadoEm: "desc" }, distinct: ["usuarioId"], select: { usuarioId: true, criadoEm: true, acao: true, ip: true, aparelho: true } }),
  ]);
  return pessoas.map((p) => {
    const meus = grupos.filter((g) => g.usuarioId === p.id);
    const n = (a: string) => meus.find((g) => g.acao === a)?._count._all ?? 0;
    const u = ultimos.find((x) => x.usuarioId === p.id);
    return {
      ...p,
      passos: meus.reduce((t, g) => t + g._count._all, 0),
      conversas: n("abriu_conversa"),
      mensagens: n("enviou_mensagem") + n("enviou_cartao"),
      midias: n("abriu_midia"),
      ultimo: u ? { quando: u.criadoEm.toISOString(), acao: ROTULOS[u.acao] ?? u.acao, aparelho: u.aparelho } : null,
    };
  });
}

export const ehVer = (acao: string) => VER.has(acao);
