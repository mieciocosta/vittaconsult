import "server-only";
import type { Setor } from "@/generated/prisma/enums";

/**
 * Tempo real: mensagem nova, status (entregue/lida), conversa assumida.
 *
 * Um barramento na MEMORIA do servidor (o Railway roda uma instancia so).
 * A tela escuta por /api/eventos (SSE). Cada evento leva quem e a dona e o
 * setor da conversa: o /api/eventos so repassa pra quem pode ver (mesma
 * regra do permissoes.ts). NUNCA bytes de midia aqui (licao do VittaHub,
 * 23/11: base64 viajando no tempo real custou US$ 162 de trafego num mes).
 */
export type Evento =
  | { tipo: "mensagem"; conversaId: string; responsavelId: string | null; setor: Setor | null; mensagem: unknown }
  | { tipo: "mensagem-atualizada"; conversaId: string; responsavelId: string | null; setor: Setor | null; mensagem: unknown }
  | { tipo: "conversa"; conversaId: string; responsavelId: string | null; setor: Setor | null; conversa: unknown };

type Ouvinte = (e: Evento) => void;
const g = globalThis as unknown as { __vcOuvintes?: Set<Ouvinte> };
const ouvintes = (g.__vcOuvintes ??= new Set<Ouvinte>());

export function emitir(e: Evento) {
  for (const o of ouvintes) {
    try {
      o(e);
    } catch {
      /* um ouvinte com problema nao derruba os outros */
    }
  }
}

export function ouvir(o: Ouvinte) {
  ouvintes.add(o);
  return () => ouvintes.delete(o);
}

export function quantosOuvindo() {
  return ouvintes.size;
}
