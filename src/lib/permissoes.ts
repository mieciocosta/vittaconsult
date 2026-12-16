import type { Prisma } from "@/generated/prisma/client";
import type { Papel, Setor } from "@/generated/prisma/enums";
import type { Sessao } from "./auth";

/**
 * Quem ve o que. UM lugar so, usado na lista, ao abrir, no tempo real e em
 * toda acao (licao do VittaHub: filtro espalhado vazou conversa 4 vezes).
 *
 * - MASTER e GESTAO: a clinica inteira.
 * - SUPERVISAO: a fila de leads, a propria carteira e as conversas do SETOR
 *   dela (supervisora e do setor, nao da clinica).
 * - ATENDENTE: a fila de leads (conversa sem dona) e a propria carteira.
 *   Conversa com dona e so da dona.
 */
type QuemVe = Pick<Sessao, "id" | "papel" | "setores">;
type ConversaMin = { responsavelId: string | null; setor: Setor | null };

export function veTudo(papel: Papel) {
  return papel === "MASTER" || papel === "GESTAO";
}

export function whereVisivel(s: QuemVe): Prisma.ConversaWhereInput {
  if (veTudo(s.papel)) return {};
  const ou: Prisma.ConversaWhereInput[] = [{ responsavelId: s.id }, { responsavelId: null }];
  if (s.papel === "SUPERVISAO" && s.setores.length) ou.push({ setor: { in: s.setores } });
  return { OR: ou };
}

export function podeVer(s: QuemVe, c: ConversaMin) {
  if (veTudo(s.papel)) return true;
  if (!c.responsavelId || c.responsavelId === s.id) return true;
  return s.papel === "SUPERVISAO" && !!c.setor && s.setores.includes(c.setor);
}

/** Escrever na conversa: quem pode ver pode escrever (a fila vira dela ao responder). */
export const podeEscrever = podeVer;

/** Transferir, devolver pra fila, mudar setor: a dona, a gestao e a supervisora do setor. */
export function podeGerir(s: QuemVe, c: ConversaMin) {
  if (veTudo(s.papel)) return true;
  if (c.responsavelId === s.id) return true;
  return s.papel === "SUPERVISAO" && (!c.setor || s.setores.includes(c.setor));
}

/** Cadastro de equipe, conexao do WhatsApp: so a direcao. */
export function podeAdministrar(papel: Papel) {
  return papel === "MASTER";
}

/** Numeros da casa e de cada pessoa (produtividade nominal): direcao e gestao. */
export function podeVerNumeros(papel: Papel) {
  return veTudo(papel);
}

/** Respostas rapidas: quem cuida do padrao do atendimento. */
export function podeEditarRespostas(papel: Papel) {
  return papel !== "ATENDENTE";
}

/* ─── Telefone e nome na tela ─────────────────────────────────────────── */

/** 5598970163054 vira +55 98 97016-3054. */
export function formatarTelefone(waId: string) {
  const d = waId.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) {
    const ddd = d.slice(2, 4);
    const n = d.slice(4);
    return `+55 ${ddd} ${n.slice(0, n.length - 4)}-${n.slice(-4)}`;
  }
  return `+${d}`;
}

/**
 * Anti-furto de clientes (regra do VittaHub): nas LISTAS a equipe ve o
 * telefone mascarado; com a conversa aberta, completo. Direcao e gestao
 * veem sempre completo.
 */
export function telefoneNaLista(waId: string, papel: Papel) {
  const t = formatarTelefone(waId);
  if (veTudo(papel)) return t;
  return t.replace(/(\d{2}) (\d+)-(\d{4})$/, (_m, ddd: string, meio: string, fim: string) => `${ddd} ${"•".repeat(meio.length)}-${fim}`);
}

/** "VC-0012": a numeracao do cliente na tela. */
export function codigoCliente(codigo: number) {
  return `VC-${String(codigo).padStart(4, "0")}`;
}

/**
 * Nome na tela, nunca so numeros (regra do VittaHub, 09/12): sem nome de
 * verdade, aparece "Cliente VC-0012". Nunca gravar isso no banco: e so tela.
 */
export function nomeDeExibicao(c: { nome: string | null; codigo: number }) {
  const n = (c.nome ?? "").trim();
  if (!n || /^[\d\s+()@.-]+$/.test(n)) return `Cliente ${codigoCliente(c.codigo)}`;
  return n;
}
