import "server-only";
import { prisma } from "./prisma";
import { auditar } from "./auditoria";
import * as wa from "./whatsapp";
import {
  CONTA_RUIM,
  MODELOS_POR_CONTATO_SEMANA,
  dentroDoHorario,
  filtroConteudo,
  filtroLinks,
  limiteDia,
  limiteHora,
  motivoPausa,
  type SaudeMeta,
} from "./travas-regras";

/**
 * 🛡️ TRAVAS CONTRA BANIMENTO (ordem do dono, 21/12: "pega do VittaHub o cuidado
 * pra evitar banimento e ferir as políticas da Meta; estuda lá, pega e implanta
 * aqui"). Mesma régua do services/metaTravas.js do VittaHub. Não têm botão de
 * desligar. Passa por elas tudo que a CLÍNICA INICIA: aqui, o modelo fora da
 * janela de 24h (não existe mensagem automática nem envio em lote no
 * VittaConsult). A resposta de uma pessoa dentro das 24h só respeita o ritmo de
 * 1 mensagem por segundo (lib/whatsapp.ts).
 *
 *   · saúde do número: qualidade YELLOW/RED, número LIMITED/BLOCKED ou aviso
 *     grave da conta → pausa os modelos (as respostas continuam);
 *   · opt-in: só fala primeiro com quem já escreveu pra clínica ou é paciente
 *     do VittaMed; opt-out ("parar", "sair"…) é pra sempre;
 *   · limites: META_LIMITE_HORA (30) e META_LIMITE_DIA (150) modelos da casa,
 *     seg a sáb das 8h às 19h, no máximo 2 modelos por cliente na semana;
 *   · conteúdo: modelo sem preço nem promoção, sem nome comercial de remédio e
 *     com link só do site da clínica (mais os dois links do cartão oficial).
 * Todo bloqueio fica em meta_bloqueios (código, motivo, final do telefone).
 */

const digitos = (p: string | null | undefined) => String(p ?? "").replace(/\D/g, "");
const finalFone = (p: string | null | undefined) => digitos(p).slice(-4) || null;

/* ─── Registro de bloqueio ──────────────────────────────────────────────── */
export async function registrarBloqueio(codigo: string, motivo: string, waId?: string | null, origem?: string | null, usuarioId?: string | null) {
  console.warn(`[vittaconsult] ${codigo}: ${motivo}${waId ? ` (final ${finalFone(waId)})` : ""}${origem ? ` · ${origem}` : ""}`);
  await prisma.bloqueioMeta
    .create({ data: { codigo, motivo: motivo.slice(0, 300), finalFone: finalFone(waId), origem: origem?.slice(0, 80) ?? null, usuarioId: usuarioId ?? null } })
    .catch(() => null);
}
export const ultimosBloqueios = (n = 15) => prisma.bloqueioMeta.findMany({ orderBy: { criadoEm: "desc" }, take: n }).catch(() => []);

/* ─── Saúde do número (configuracoes.meta_saude) ───────────────────────── */
let cacheSaude: { em: number; v: SaudeMeta | null } = { em: 0, v: null };
export async function lerSaude(): Promise<SaudeMeta> {
  if (cacheSaude.v && Date.now() - cacheSaude.em < 15000) return cacheSaude.v;
  const r = await prisma.configuracao.findUnique({ where: { chave: "meta_saude" } }).catch(() => null);
  const v = (r?.valor as SaudeMeta | undefined) ?? {};
  cacheSaude = { em: Date.now(), v };
  return v;
}

export type NovaSaude = {
  qualidade?: string | null;
  podeEnviar?: string | null;
  limite?: string | null;
  contaAlerta?: string | null; // null limpa um alerta antigo
  contaEvento?: string | null;
  alerta?: { tipo: string | null; gravidade: string | null; descricao: string } | null;
  origem?: string;
};

/* Uma gravação por vez: a Meta manda avisos juntos (qualidade + conta + alerta)
   e, em paralelo, um apagava o que o outro acabou de gravar (lição do VittaHub). */
let fila: Promise<unknown> = Promise.resolve();
export function atualizarSaude(novo: NovaSaude) {
  const vez = fila.then(() => gravarSaude(novo));
  fila = vez.catch(() => null);
  return vez;
}
async function gravarSaude(novo: NovaSaude): Promise<SaudeMeta> {
  cacheSaude = { em: 0, v: null };
  const atual = await lerSaude();
  const s: SaudeMeta = { ...atual };
  if (novo.qualidade) s.qualidade = String(novo.qualidade).toUpperCase();
  if (novo.podeEnviar) s.pode_enviar = String(novo.podeEnviar).toUpperCase();
  if (novo.limite) s.limite = novo.limite;
  if ("contaAlerta" in novo) s.conta_alerta = novo.contaAlerta ?? null;
  if (novo.contaEvento) s.conta_evento = { evento: novo.contaEvento, em: new Date().toISOString() };
  if (novo.alerta) s.alertas = [{ ...novo.alerta, em: new Date().toISOString() }, ...(s.alertas ?? [])].slice(0, 20);
  const motivo = motivoPausa(s);
  s.pausado = !!motivo;
  s.motivo = motivo;
  s.em = new Date().toISOString();
  s.origem = novo.origem ?? s.origem ?? null;
  await prisma.configuracao
    .upsert({ where: { chave: "meta_saude" }, create: { chave: "meta_saude", valor: s }, update: { valor: s } })
    .catch(() => null);
  cacheSaude = { em: Date.now(), v: s };
  if (!!s.pausado !== !!atual.pausado) {
    console.warn(`[vittaconsult] ${s.pausado ? "META_PAUSA" : "META_LIBERADO"}: ${motivo ?? "número saudável"}`);
    await auditar(null, s.pausado ? "whatsapp_pausou_modelos" : "whatsapp_liberou_modelos", null, { motivo });
  }
  return s;
}

/* ─── Opt-in: já escreveu pra clínica, ou é paciente do VittaMed ──────── */
export async function temOptIn(contatoId: string, waId: string) {
  const escreveu = await prisma.mensagem.findFirst({ where: { direcao: "ENTRADA", conversa: { contatoId } }, select: { id: true } }).catch(() => null);
  if (escreveu) return true;
  const fim = digitos(waId).slice(-8);
  if (fim.length < 8) return false;
  const paciente = await prisma.paciente
    .findFirst({ where: { OR: [{ telefone: { endsWith: fim } }, { telefonePaciente: { endsWith: fim } }] }, select: { id: true } })
    .catch(() => null);
  return !!paciente;
}

/* ─── Contagem dos modelos que a clínica manda ────────────────────────── */
const modeloQueSaiu = { tipo: "MODELO" as const, direcao: "SAIDA" as const, status: { not: "FALHOU" as const } };
export async function contagens() {
  const agora = Date.now();
  const hojeSlz = new Date(agora - 3 * 3600000).toISOString().slice(0, 10);
  const inicioDia = new Date(`${hojeSlz}T03:00:00.000Z`);
  const [hora, dia] = await Promise.all([
    prisma.mensagem.count({ where: { ...modeloQueSaiu, criadaEm: { gt: new Date(agora - 3600000) } } }).catch(() => 0),
    prisma.mensagem.count({ where: { ...modeloQueSaiu, criadaEm: { gte: inicioDia } } }).catch(() => 0),
  ]);
  return { hora, dia, limiteHora: limiteHora(), limiteDia: limiteDia() };
}
export const modelosNaSemana = (contatoId: string) =>
  prisma.mensagem.count({ where: { ...modeloQueSaiu, conversa: { contatoId }, criadaEm: { gt: new Date(Date.now() - 7 * 86400000) } } }).catch(() => 0);

/* ─── A porta da clínica: pode INICIAR este envio? ─────────────────────── */
export type Veredito = { ok: true } | { ok: false; codigo: string; motivo: string };

/**
 * contato: quem recebe. texto: o que a pessoa preencheu no modelo (parâmetros).
 * simular: só pergunta (a tela avisa antes), sem gravar bloqueio.
 */
export async function podeIniciar(
  contato: { id: string; waId: string; optOut: boolean },
  opts: { texto?: string; origem?: string; usuarioId?: string | null; simular?: boolean } = {},
): Promise<Veredito> {
  const nega = async (codigo: string, motivo: string): Promise<Veredito> => {
    if (!opts.simular) await registrarBloqueio(codigo, motivo, contato.waId, opts.origem ?? "modelo", opts.usuarioId);
    return { ok: false, codigo, motivo };
  };
  const saude = await lerSaude();
  if (saude.pausado) return nega("PAUSA_QUALIDADE", `os modelos estão pausados: ${saude.motivo}`);
  if (contato.optOut) return nega("OPT_OUT", "o cliente pediu para não receber mensagens da clínica");
  if (!(await temOptIn(contato.id, contato.waId))) return nega("SEM_OPT_IN", "o cliente nunca escreveu pra clínica e não é paciente do VittaMed");
  const conteudo = filtroConteudo(opts.texto);
  if (!conteudo.ok) return nega("CONTEUDO_BLOQUEADO", `${conteudo.motivo}: modelo não fala de preço, promoção nem nome de remédio`);
  const links = filtroLinks(opts.texto);
  if (!links.ok) return nega("LINK_BLOQUEADO", links.motivo);
  if ((await modelosNaSemana(contato.id)) >= MODELOS_POR_CONTATO_SEMANA)
    return nega("LIMITE_CONTATO", `este cliente já recebeu ${MODELOS_POR_CONTATO_SEMANA} modelos nos últimos 7 dias`);
  if (!dentroDoHorario()) return nega("FORA_DO_HORARIO", "modelo só sai de segunda a sábado, das 8h às 19h");
  const c = await contagens();
  if (c.dia >= c.limiteDia) return nega("LIMITE_DIA", `a clínica já mandou ${c.limiteDia} modelos hoje (limite do dia)`);
  if (c.hora >= c.limiteHora) return nega("LIMITE_HORA", `a clínica já mandou ${c.limiteHora} modelos na última hora; espere um pouco`);
  return { ok: true };
}

/* ─── Avisos da Meta pelo webhook ─────────────────────────────────────── */

/** O aviso é do NOSSO número? (a Meta manda pelo telefone, não pelo id) */
async function numeroNosso(telefone: string | null | undefined) {
  const fim = digitos(telefone).slice(-8);
  if (!fim) return true;
  const st = await wa.statusNumero().catch(() => null);
  const nosso = st && !("erro" in st) ? digitos(st.display_phone_number).slice(-8) : "";
  return !nosso || nosso === fim;
}

type ValorAviso = Record<string, unknown>;
const txt = (v: unknown) => (v == null ? "" : String(v));

/** 📉 Qualidade e limite: FLAGGED = a Meta rebaixou, UNFLAGGED = voltou. */
export async function avisoQualidade(v: ValorAviso) {
  if (!(await numeroNosso(txt(v.display_phone_number)))) return;
  const ev = txt(v.event).toUpperCase();
  const qualidade = txt(v.quality_rating || v.current_quality) || (ev === "FLAGGED" ? "YELLOW" : ev === "UNFLAGGED" ? "GREEN" : "");
  console.warn(`[vittaconsult] META qualidade: ${ev} ${qualidade} limite=${txt(v.current_limit) || "?"}`);
  await atualizarSaude({ qualidade: qualidade || null, limite: txt(v.current_limit) || null, origem: `webhook ${ev || "qualidade"}` });
}

/** 🔴 Conta: restrita, desativada, banida… pausa os modelos. */
export async function avisoConta(v: ValorAviso) {
  if (v.phone_number && !(await numeroNosso(txt(v.phone_number)))) return;
  const ev = txt(v.event).toUpperCase();
  const ruim = CONTA_RUIM.test(ev);
  console.warn(`[vittaconsult] META conta: ${ev}`);
  await atualizarSaude({ contaEvento: ev || null, contaAlerta: ruim ? ev : null, origem: "account_update" });
}

export async function avisoAlerta(v: ValorAviso) {
  const alerta = {
    tipo: txt(v.alert_type || v.type) || null,
    gravidade: txt(v.alert_severity || v.severity) || null,
    descricao: txt(v.alert_description || v.description).slice(0, 300),
  };
  console.warn(`[vittaconsult] META alerta: ${alerta.gravidade ?? ""} ${alerta.tipo ?? ""}`);
  await atualizarSaude({ alerta, origem: "account_alerts" });
  await auditar(null, "whatsapp_alerta_meta", null, { tipo: alerta.tipo, gravidade: alerta.gravidade });
}

/** 📄 Modelo aprovado, recusado, pausado… a lista de modelos é lida de novo. */
export async function avisoModelo(v: ValorAviso) {
  const ev = txt(v.event).toUpperCase();
  wa.esquecerModelos();
  console.log(`[vittaconsult] META modelo ${txt(v.message_template_name)}: ${ev} ${txt(v.reason)}`);
  await auditar(null, "whatsapp_modelo_meta", null, { modelo: txt(v.message_template_name).slice(0, 80), evento: ev, motivo: txt(v.reason).slice(0, 80) || null });
}

/* ─── Vigia: de 10 em 10 min pergunta à Meta como está o número ───────── */
let vigiando = false;
export function iniciarVigiaMeta() {
  if (vigiando) return;
  vigiando = true;
  const rodada = async () => {
    if (!wa.credenciais()) return;
    const st = await wa.statusNumero({ forcar: true }).catch(() => null);
    if (!st || "erro" in st) return;
    await atualizarSaude({ qualidade: st.quality_rating ?? null, podeEnviar: st.health_status?.can_send_message ?? null, limite: st.messaging_limit_tier ?? null, origem: "vigia" });
  };
  setTimeout(() => rodada().catch(() => null), 20000);
  setInterval(() => rodada().catch(() => null), 10 * 60000);
}

/* ─── O retrato pra tela WhatsApp (sem dado de cliente) ─────────────── */
export async function estadoTravas() {
  const seteDias = new Date(Date.now() - 7 * 86400000);
  const [saude, c, bloqueios, optOuts, optOuts7, bloq7] = await Promise.all([
    lerSaude(),
    contagens(),
    ultimosBloqueios(12),
    prisma.contato.count({ where: { optOut: true } }).catch(() => 0),
    prisma.contato.count({ where: { optOut: true, optOutEm: { gt: seteDias } } }).catch(() => 0),
    prisma.bloqueioMeta.count({ where: { criadoEm: { gt: seteDias } } }).catch(() => 0),
  ]);
  return { saude, contagens: c, bloqueios, optOuts, optOuts7, bloqueios7: bloq7, horario: dentroDoHorario() };
}
