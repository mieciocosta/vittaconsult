import { ENDERECO, INSTAGRAM } from "./cartao";

/**
 * 🛡️ As REGRAS das travas contra banimento, puras (sem banco), pra a tela e o
 * teste usarem a mesma régua do servidor. Trazidas do VittaHub
 * (services/metaTravas.js), onde nasceram depois que o número principal caiu
 * por disparo (20/10): o 7016 passou por elas e nunca foi restrito por conteúdo.
 * O resto (contagens, saúde do número, opt-in) mora em lib/travas.ts.
 */

/* ─── Opt-out: o pedido precisa ser a mensagem inteira (ou quase) ─────── */
// "parar", "pare de me mandar", "sair", "não quero mais receber": conta.
// "quero cancelar a consulta" ou "não pare o tratamento": NÃO conta (antes, "cancelar" travava a conversa).
const RE_PARAR = /^\s*(parar|pare|sair|stop|descadastrar|descadastra|n[aã]o\s+quero\s+(mais\s+)?receber)\b[\s\S]{0,60}$/i;
export const ehPedidoDeParar = (texto: string | null | undefined) => {
  const t = String(texto ?? "").trim();
  return t.length > 0 && t.length <= 80 && RE_PARAR.test(t);
};

/* ─── Horário: seg a sáb, 8h às 19h de São Luís (UTC-3 fixo) ───────────── */
const slz = (ms: number) => new Date(ms - 3 * 3600 * 1000);
export function dentroDoHorario(ms = Date.now()) {
  if (process.env.META_HORARIO_LIVRE === "1") return true; // SÓ em teste local
  const d = slz(ms);
  return d.getUTCDay() !== 0 && d.getUTCHours() >= 8 && d.getUTCHours() < 19;
}

/* ─── Conteúdo do que a clínica INICIA (modelo) ─────────────────────────── */
const TERMOS_COMERCIAIS: [RegExp, string][] = [
  [/R\$/, "R$"],
  [/\bpre[çc]os?\b/i, "preço"],
  [/\bvalor(es)?\b/i, "valor"],
  [/\bofertas?\b/i, "oferta"],
  [/\bdescontos?\b/i, "desconto"],
  [/\bpromo[çc](ão|ao|ões|oes|ional|ionais)\b/i, "promoção"],
  [/\bgr[áa]tis\b/i, "grátis"],
  [/\bv[áa]lid[oa]s?\s+at[ée]\b/i, "válido até"],
  [/\bcompre(m)?\b/i, "compre"],
  [/[úu]ltimas\s+(unidades|vagas)/i, "últimas vagas"],
];
/* Nome comercial de remédio a Meta trata como publicidade de saúde. A lista do
   VittaHub (vacinas e remédios) + os mais falados em consultas e terapias. */
const MARCAS = [
  "Tylenol", "Novalgina", "Dorflex", "Allegra", "Zyrtec", "Amoxil", "Clavulin", "Decadron",
  "Ritalina", "Concerta", "Venvanse", "Rivotril", "Neuleptil", "Aristab", "Abilify", "Risperdal", "Depakote", "Depakene",
  "Tegretol", "Trileptal", "Topamax", "Zoloft", "Prozac", "Lexapro", "Strattera", "Melatonina",
  "Bexsero", "Prevenar", "Infanrix", "Hexaxim", "Rotarix", "Gardasil", "Qdenga", "Shingrix", "Beyfortus",
];
const RE_MARCAS = new RegExp(`\\b(${MARCAS.join("|")})\\b`, "i");

export function filtroConteudo(texto: string | null | undefined): { ok: true } | { ok: false; motivo: string } {
  const t = String(texto ?? "");
  for (const [re, nome] of TERMOS_COMERCIAIS) if (re.test(t)) return { ok: false, motivo: `conteúdo comercial ("${nome}")` };
  const m = t.match(RE_MARCAS);
  if (m) return { ok: false, motivo: `nome comercial de remédio ou vacina ("${m[0]}")` };
  return { ok: true };
}

/* ─── Links: só o site da clínica e os dois do cartão oficial ─────────── */
const RE_URL = /(?:https?:\/\/|www\.)[^\s<>()]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|br|net|org|ly|gl|me|link|site|app|io|co|info)(?:\/[^\s<>()]*)?/gi;
const limparUrl = (u: string) => u.replace(/[.,;:!?*_)\]]+$/, "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").toLowerCase();
const LINKS_DO_CARTAO = ([...ENDERECO, INSTAGRAM].join(" ").match(RE_URL) ?? []).map(limparUrl);

export function filtroLinks(texto: string | null | undefined): { ok: true } | { ok: false; motivo: string } {
  for (const bruto of String(texto ?? "").match(RE_URL) ?? []) {
    const u = limparUrl(bruto);
    const host = u.split("/")[0];
    if (host === "vittalissaude.com.br" || host.endsWith(".vittalissaude.com.br")) continue;
    if (LINKS_DO_CARTAO.some((l) => u === l || u === l.replace(/\/$/, "") || u.replace(/\/$/, "") === l.replace(/\/$/, ""))) continue;
    return { ok: false, motivo: `link fora do site da clínica (${host})` };
  }
  return { ok: true };
}

/* ─── Saúde do número ───────────────────────────────────────────────────── */
export type SaudeMeta = {
  qualidade?: string | null;
  pode_enviar?: string | null;
  limite?: string | null;
  conta_alerta?: string | null;
  conta_evento?: { evento: string; em: string } | null;
  alertas?: { tipo: string | null; gravidade: string | null; descricao: string; em: string }[];
  pausado?: boolean;
  motivo?: string | null;
  em?: string;
  origem?: string | null;
};
export const CONTA_RUIM = /DISABLE|VIOLATION|RESTRICT|DELETED|REMOVED|OFFBOARD|BAN|DISCONNECT/i;

/** Qualidade amarela/vermelha, número LIMITED/BLOCKED ou aviso grave da conta = pausa o que a clínica inicia. */
export function motivoPausa(s: SaudeMeta): string | null {
  const q = String(s.qualidade ?? "").toUpperCase();
  if (q === "YELLOW" || q === "RED") return `qualidade do número ${q === "RED" ? "BAIXA (vermelha)" : "MÉDIA (amarela)"} na Meta`;
  const p = String(s.pode_enviar ?? "").toUpperCase();
  if (p === "LIMITED" || p === "BLOCKED") return `a Meta marcou o número como ${p} para envio`;
  if (s.conta_alerta) return `aviso da conta na Meta: ${s.conta_alerta}`;
  return null;
}

/* ─── Os números das regras (a tela mostra, o servidor confere) ────────── */
export const MODELOS_POR_CONTATO_SEMANA = 2;
export const limiteHora = () => Math.max(1, Number(process.env.META_LIMITE_HORA) || 30);
export const limiteDia = () => Math.max(1, Number(process.env.META_LIMITE_DIA) || 150);
/** Só modelo de UTILIDADE sai (aviso de atendimento). Marketing não sai, nem que alguém crie um na Meta. */
export const categoriaPermitida = (cat: string | null | undefined) => String(cat ?? "").toUpperCase() === "UTILITY";

export const REGRAS_TEXTO = [
  "Resposta da equipe dentro das 24h depois da última mensagem do cliente: livre, no máximo 1 mensagem por segundo.",
  "Fora das 24h, só modelo de UTILIDADE aprovado pela Meta. Modelo de marketing não sai.",
  `No máximo ${MODELOS_POR_CONTATO_SEMANA} modelos por cliente em 7 dias.`,
  "Modelo só de segunda a sábado, das 8h às 19h.",
  "Modelo só pra quem já escreveu pra clínica ou é paciente do VittaMed (nunca lista comprada).",
  "Quem pede pra parar (\"parar\", \"sair\", \"não quero receber\") nunca mais recebe modelo.",
  "Modelo sem preço, valor, desconto ou promoção, sem nome comercial de remédio, e com link só do site da clínica.",
  "Envio em lote não existe aqui: toda mensagem sai porque uma pessoa tocou em enviar.",
  "Se a Meta baixar a qualidade do número ou restringir a conta, os modelos param sozinhos; as respostas da equipe continuam.",
];
