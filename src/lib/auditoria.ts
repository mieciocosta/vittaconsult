import "server-only";
import { headers } from "next/headers";
import { prisma } from "./prisma";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Trilha de acoes, RICA (16/12, ordem do dono no VittaHub: "quem foi, a hora,
 * o que, mostra o que acessou, a imagem, tudo"). Cada passo leva quem, quando,
 * o que, o alvo (conversa, usuario...), a INTERNET de onde veio (IP) e o
 * APARELHO (navegador e sistema, resumidos). Nunca trava a operacao (falhou o
 * log, a acao segue) e nunca guarda dado sensivel: ids, nomes de acao e
 * contagens; nunca senha, token, telefone de cliente ou texto de mensagem.
 */
export async function auditar(usuarioId: string | null, acao: string, alvo?: string | null, detalhes?: Record<string, unknown>) {
  try {
    const { ip, aparelho } = await origemDoPedido();
    await prisma.auditoria.create({ data: { usuarioId, acao, alvo: alvo ?? null, detalhes: (detalhes as Prisma.InputJsonValue | undefined) ?? undefined, ip, aparelho } });
  } catch (e) {
    console.warn("[vittaconsult] auditoria falhou:", String((e as Error).message).slice(0, 100));
  }
}

/** IP (o 1o do X-Forwarded-For: o Railway sobrescreve, nao da pra forjar) e o aparelho resumido. Fora de um pedido (webhook, relogio) fica vazio. */
export async function origemDoPedido(): Promise<{ ip: string | null; aparelho: string | null }> {
  try {
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim() || null;
    return { ip, aparelho: resumirAparelho(h.get("user-agent")) };
  } catch {
    return { ip: null, aparelho: null };
  }
}

/** "iPhone · Safari", "Android · Chrome", "Windows · Edge", "Mac · Chrome": o que importa pra saber de onde a pessoa entrou. */
export function resumirAparelho(ua: string | null | undefined) {
  const t = String(ua ?? "");
  if (!t) return null;
  const sistema = /iPhone/.test(t) ? "iPhone" : /iPad/.test(t) ? "iPad" : /Android/.test(t) ? "Android" : /Windows/.test(t) ? "Windows" : /Mac OS X|Macintosh/.test(t) ? "Mac" : /Linux/.test(t) ? "Linux" : "outro";
  const navegador = /Edg\//.test(t) ? "Edge" : /OPR\//.test(t) ? "Opera" : /SamsungBrowser/.test(t) ? "Samsung" : /Firefox\//.test(t) ? "Firefox" : /Chrome\//.test(t) ? "Chrome" : /Safari\//.test(t) ? "Safari" : "navegador";
  const celular = /Mobile|iPhone|Android/.test(t) && !/iPad/.test(t);
  return `${sistema} · ${navegador}${celular ? " · celular" : ""}`;
}
