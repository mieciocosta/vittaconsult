import { sessaoLiberada } from "@/lib/auth";
import { ouvir, type Evento } from "@/lib/eventos";
import { podeVer } from "@/lib/permissoes";

export const dynamic = "force-dynamic";

/**
 * Tempo real por SSE: a tela abre uma conexao e recebe mensagem nova, status
 * e conversa atualizada. So o que a pessoa pode ver passa (mesma regra da
 * lista). Um "ping" a cada 25 s mantem a conexao viva atras do Railway.
 */
export async function GET(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return new Response("Entre de novo", { status: 401 });
  const enc = new TextEncoder();
  let parar: (() => void) | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;
  const stream = new ReadableStream({
    start(ctrl) {
      const mandar = (nome: string, dados: unknown) => {
        try {
          ctrl.enqueue(enc.encode(`event: ${nome}\ndata: ${JSON.stringify(dados)}\n\n`));
        } catch {
          /* conexao fechada */
        }
      };
      mandar("oi", { id: s.id });
      parar = ouvir((e: Evento) => {
        if (!podeVer(s, { responsavelId: e.responsavelId, setor: e.setor })) return;
        mandar(e.tipo, e.tipo === "conversa" ? { conversaId: e.conversaId, conversa: e.conversa } : { conversaId: e.conversaId, mensagem: e.mensagem });
      });
      ping = setInterval(() => mandar("ping", Date.now()), 25000);
      req.signal.addEventListener("abort", () => {
        parar?.();
        if (ping) clearInterval(ping);
        try {
          ctrl.close();
        } catch {
          /* ja fechada */
        }
      });
    },
    cancel() {
      parar?.();
      if (ping) clearInterval(ping);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
