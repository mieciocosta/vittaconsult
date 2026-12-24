import "server-only";
import { prisma } from "./prisma";
import * as vm from "./vittamed";
import { hojeISO } from "./datas";
import { importarEquipeDoVittamed } from "./equipe-vittamed";

/**
 * Sincronizacao com o VittaMed: profissionais, pacientes, atendimentos
 * (60 dias pra tras, 60 pra frente) e planos. Rodar de novo e inofensivo
 * (tudo por `externoId`), nada e inventado (campo que o VittaMed nao tem
 * fica vazio) e nada daqui apaga nada de la.
 *
 * Roda no boot (30 s depois de subir) e a cada 30 min (instrumentation.ts),
 * e pelo botao "Sincronizar agora" na tela Integracao. O resultado fica em
 * configuracoes.sincronizacao_vittamed (quando, ok, erro, contagens).
 */

export const ORIGEM_VITTAMED = "VITTAMED";
export const ORIGEM_DEMO = "DEMO";

export type ResumoSincronizacao = {
  ok: boolean;
  quando: string;
  erro?: string;
  profissionais: number;
  pacientes: number;
  atendimentos: number;
  planos: number;
  casados: number;
  duracaoMs: number;
  equipe?: { ok: boolean; erro?: string; criados: number; ligados: number; desligados: number; religados: number; total: number };
};

const somaDias = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const dataPura = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00.000Z`) : null);
const digitos = (t: string | null | undefined) => String(t ?? "").replace(/\D/g, "");

let rodando: Promise<ResumoSincronizacao> | null = null;

/** Uma sincronizacao por vez: o botao e o relogio podem coincidir. */
export function sincronizarComVittamed(): Promise<ResumoSincronizacao> {
  if (rodando) return rodando;
  rodando = sincronizar().finally(() => {
    rodando = null;
  });
  return rodando;
}

async function sincronizar(): Promise<ResumoSincronizacao> {
  const inicio = Date.now();
  const resumo: ResumoSincronizacao = { ok: false, quando: new Date().toISOString(), profissionais: 0, pacientes: 0, atendimentos: 0, planos: 0, casados: 0, duracaoMs: 0 };
  const falhar = async (erro: string) => {
    resumo.erro = erro;
    resumo.duracaoMs = Date.now() - inicio;
    await guardar(resumo);
    return resumo;
  };

  // 1. profissionais
  const rp = await vm.listarProfissionais();
  if (!rp.ok) return falhar("erro" in rp ? rp.erro : rp.aviso);
  const idProf = new Map<number, string>();
  for (const p of rp.dados.itens) {
    const r = await prisma.profissional.upsert({
      where: { externoId: p.id },
      create: { externoId: p.id, nome: p.nome, perfil: p.perfil, especialidades: p.especialidades, cor: p.cor, ativo: p.ativo },
      update: { nome: p.nome, perfil: p.perfil, especialidades: p.especialidades, cor: p.cor, ativo: p.ativo, atualizadoEm: new Date() },
      select: { id: true },
    });
    idProf.set(p.id, r.id);
    resumo.profissionais++;
  }

  // 2. pacientes (incremental: so quem mudou desde a ultima rodada boa; a 1a traz todos)
  const anterior = await lerUltima();
  const desde = anterior?.ok ? somaDias(anterior.quando.slice(0, 10), -2) : null;
  const idPac = new Map<number, string>();
  for (let pagina = 1; pagina < 200; pagina++) {
    const r = await vm.listarPacientes(pagina, desde ? `${desde}T00:00:00.000Z` : null);
    if (!r.ok) return falhar("erro" in r ? r.erro : r.aviso);
    for (const p of r.dados.itens) {
      const u = await prisma.paciente.upsert({
        where: { externoId: p.id },
        create: {
          externoId: p.id, origem: ORIGEM_VITTAMED, nome: p.nome, nascimento: dataPura(p.nascimento), sexo: p.sexo, responsavel: p.responsavel,
          telefone: digitos(p.telefone) || null, telefonePaciente: digitos(p.telefone_paciente) || null, bairro: p.bairro, cidade: p.cidade,
          classificacao: p.classificacao, profissionalId: p.profissional_responsavel_id ? (idProf.get(p.profissional_responsavel_id) ?? null) : null,
          emAcompanhamento: p.em_acompanhamento, ativo: p.ativo,
        },
        update: {
          nome: p.nome, nascimento: dataPura(p.nascimento), sexo: p.sexo, responsavel: p.responsavel,
          telefone: digitos(p.telefone) || null, telefonePaciente: digitos(p.telefone_paciente) || null, bairro: p.bairro, cidade: p.cidade,
          classificacao: p.classificacao, profissionalId: p.profissional_responsavel_id ? (idProf.get(p.profissional_responsavel_id) ?? null) : null,
          emAcompanhamento: p.em_acompanhamento, ativo: p.ativo, atualizadoEm: new Date(),
        },
        select: { id: true },
      });
      idPac.set(p.id, u.id);
      resumo.pacientes++;
    }
    if (r.dados.itens.length < r.dados.por) break;
  }
  // os pacientes que nao mudaram ainda precisam do id local pros atendimentos
  const todos = await prisma.paciente.findMany({ where: { externoId: { not: null } }, select: { id: true, externoId: true } });
  for (const p of todos) if (p.externoId != null && !idPac.has(p.externoId)) idPac.set(p.externoId, p.id);

  // 3. atendimentos
  const hoje = hojeISO();
  const ra = await vm.listarAtendimentos(somaDias(hoje, -60), somaDias(hoje, 60));
  if (!ra.ok) return falhar("erro" in ra ? ra.erro : ra.aviso);
  for (const a of ra.dados.itens) {
    const pacienteId = idPac.get(a.paciente_id);
    const dia = dataPura(a.data);
    if (!pacienteId || !dia) continue; // paciente que o VittaMed nao mandou (inativo): nao inventamos
    const dados = {
      pacienteId, profissionalId: idProf.get(a.profissional_id) ?? null, dia, hora: a.hora, horaFim: a.hora_fim, tipo: a.tipo, nomeTipo: a.nome_tipo,
      status: a.status, presenca: a.presenca, sessaoNumero: a.sessao_numero, local: a.local, setor: a.setor, especialidade: a.especialidade, atualizadoEm: new Date(),
    };
    await prisma.atendimento.upsert({ where: { externoId: a.id }, create: { externoId: a.id, ...dados }, update: dados });
    resumo.atendimentos++;
  }

  // 4. planos
  const rpl = await vm.listarPlanos();
  if (!rpl.ok) return falhar("erro" in rpl ? rpl.erro : rpl.aviso);
  for (const p of rpl.dados.itens) {
    const pacienteId = idPac.get(p.paciente_id);
    if (!pacienteId) continue;
    const dados = {
      pacienteId, profissionalId: idProf.get(p.profissional_id) ?? null, titulo: p.titulo, especialidade: p.especialidade, totalSessoes: p.total_sessoes,
      feitas: p.feitas, restantes: p.restantes, acabando: p.acabando, inicio: dataPura(p.inicio), fim: dataPura(p.fim), status: p.status, local: p.local, atualizadoEm: new Date(),
    };
    await prisma.plano.upsert({ where: { externoId: p.id }, create: { externoId: p.id, ...dados }, update: dados });
    resumo.planos++;
  }

  // 5. a equipe (quem não é profissional de saúde) vira acesso aqui; falha dela não derruba a rodada
  try {
    const re = await importarEquipeDoVittamed();
    resumo.equipe = { ok: re.ok, erro: re.erro, criados: re.criados, ligados: re.ligados, desligados: re.desligados, religados: re.religados, total: re.total };
  } catch (e) {
    resumo.equipe = { ok: false, erro: (e as Error).message, criados: 0, ligados: 0, desligados: 0, religados: 0, total: 0 };
  }

  resumo.casados = await contarCasados();
  resumo.ok = true;
  resumo.duracaoMs = Date.now() - inicio;
  await guardar(resumo);
  return resumo;
}

/** Quantos pacientes tem conversa aqui (mesmos 8 ultimos digitos do telefone). */
async function contarCasados() {
  const r = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(DISTINCT p.id)::bigint AS n FROM pacientes p
    JOIN contatos c ON p.telefone IS NOT NULL AND length(p.telefone) >= 8 AND RIGHT(c."waId", 8) = RIGHT(p.telefone, 8)`;
  return Number(r[0]?.n ?? 0);
}

async function guardar(r: ResumoSincronizacao) {
  await prisma.configuracao.upsert({ where: { chave: "sincronizacao_vittamed" }, create: { chave: "sincronizacao_vittamed", valor: r }, update: { valor: r } }).catch(() => null);
}

export async function lerUltima(): Promise<ResumoSincronizacao | null> {
  const c = await prisma.configuracao.findUnique({ where: { chave: "sincronizacao_vittamed" } }).catch(() => null);
  return (c?.valor as ResumoSincronizacao | undefined) ?? null;
}

let relogio: ReturnType<typeof setInterval> | null = null;
/** No boot: 30 s depois e a cada 30 min, so com a ponte configurada.
    💰 24/12 (fatura do Railway): era a cada 10 min, e cada rodada reescreve milhares de linhas
    (atendimentos de -60 a +60 dias) mesmo sem mudança, nos dois bancos. O "Sincronizar agora"
    da Integração continua puxando na hora. */
export function iniciarSincronizacaoPeriodica() {
  if (relogio || !vm.pontePronta()) return;
  const roda = () => sincronizarComVittamed().then((r) => console.log(`[vittaconsult] VittaMed: ${r.ok ? `${r.pacientes} pacientes, ${r.atendimentos} atendimentos, ${r.planos} planos` : `FALHOU (${r.erro})`}`)).catch(() => {});
  setTimeout(roda, 30000);
  relogio = setInterval(roda, 30 * 60000);
}

/* ─── O que a conversa mostra ───────────────────────────────────────── */

export type FamiliaDaConversa = {
  pacientes: {
    id: string;
    externoId: number | null;
    nome: string;
    idade: string | null;
    responsavel: string | null;
    profissional: string | null;
    classificacao: string | null;
    proximo: { dia: string; hora: string; nomeTipo: string; profissional: string | null; especialidade: string | null; status: string } | null;
    ultimo: { dia: string; nomeTipo: string; presenca: string | null } | null;
    plano: { titulo: string; feitas: number; total: number | null; restantes: number | null; acabando: boolean } | null;
    faltasRecentes: number;
    link: string | null;
  }[];
};

export function idadeDe(nascimento: Date | null, hoje = new Date()) {
  if (!nascimento) return null;
  const meses = (hoje.getUTCFullYear() - nascimento.getUTCFullYear()) * 12 + (hoje.getUTCMonth() - nascimento.getUTCMonth()) - (hoje.getUTCDate() < nascimento.getUTCDate() ? 1 : 0);
  if (meses < 0) return null;
  if (meses < 24) return `${meses} ${meses === 1 ? "mês" : "meses"}`;
  const anos = Math.floor(meses / 12);
  return `${anos} ${anos === 1 ? "ano" : "anos"}`;
}

const dia = (d: Date) => d.toISOString().slice(0, 10);

/** Os pacientes ligados a um telefone (8 ultimos digitos), com o que importa pro atendimento. */
export async function familiaDoTelefone(waId: string): Promise<FamiliaDaConversa> {
  const fim = digitos(waId).slice(-8);
  if (fim.length < 8) return { pacientes: [] };
  const pacientes = await prisma.paciente.findMany({
    where: { ativo: true, OR: [{ telefone: { endsWith: fim } }, { telefonePaciente: { endsWith: fim } }] },
    include: {
      profissional: { select: { nome: true } },
      planos: { where: { status: "ativo" }, orderBy: { inicio: "desc" }, take: 1 },
      atendimentos: { orderBy: [{ dia: "asc" }, { hora: "asc" }], include: { profissional: { select: { nome: true, especialidades: true } } } },
    },
    orderBy: { nome: "asc" },
    take: 6,
  });
  const hoje = hojeISO();
  const ha60 = somaDias(hoje, -60);
  return {
    pacientes: pacientes.map((p) => {
      const futuros = p.atendimentos.filter((a) => dia(a.dia) >= hoje && !["cancelado", "faltou", "finalizado"].includes(a.status));
      const passados = p.atendimentos.filter((a) => dia(a.dia) < hoje || a.status === "finalizado");
      const prox = futuros[0] ?? null;
      const ult = passados[passados.length - 1] ?? null;
      const pl = p.planos[0] ?? null;
      return {
        id: p.id,
        externoId: p.externoId,
        nome: p.nome,
        idade: idadeDe(p.nascimento),
        responsavel: p.responsavel,
        profissional: p.profissional?.nome ?? null,
        classificacao: p.classificacao,
        proximo: prox ? { dia: dia(prox.dia), hora: prox.hora, nomeTipo: prox.nomeTipo, profissional: prox.profissional?.nome ?? null, especialidade: prox.especialidade ?? prox.profissional?.especialidades?.[0] ?? null, status: prox.status } : null,
        ultimo: ult ? { dia: dia(ult.dia), nomeTipo: ult.nomeTipo, presenca: ult.presenca } : null,
        plano: pl ? { titulo: pl.titulo, feitas: pl.feitas, total: pl.totalSessoes, restantes: pl.restantes, acabando: pl.acabando } : null,
        faltasRecentes: passados.filter((a) => a.presenca === "falta" && dia(a.dia) >= ha60).length,
        link: p.externoId && vm.pontePronta() ? `/api/ficha/${p.id}` : null,
      };
    }),
  };
}
