import "server-only";
import { prisma } from "./prisma";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Trilha de acoes. Nunca trava a operacao (falhou o log, a acao segue) e
 * nunca guarda dado sensivel: ids, nomes de acao e contagens, nunca senha,
 * token, telefone de cliente ou texto de mensagem.
 */
export async function auditar(usuarioId: string | null, acao: string, alvo?: string | null, detalhes?: Record<string, unknown>) {
  try {
    await prisma.auditoria.create({ data: { usuarioId, acao, alvo: alvo ?? null, detalhes: (detalhes as Prisma.InputJsonValue | undefined) ?? undefined } });
  } catch (e) {
    console.warn("[vittaconsult] auditoria falhou:", String((e as Error).message).slice(0, 100));
  }
}
