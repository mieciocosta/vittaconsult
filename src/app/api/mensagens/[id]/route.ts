import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { reenviar, reagir } from "@/lib/conversas";

export const dynamic = "force-dynamic";

/** 🔁 Reenviar a mesma linha, ou reagir com um emoji. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as { acao?: string; emoji?: string };
  try {
    if (b.acao === "reenviar") return NextResponse.json({ mensagem: await reenviar(s, id) });
    if (b.acao === "reagir") {
      await reagir(s, id, String(b.emoji ?? "").slice(0, 8));
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ erro: "Ação desconhecida" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 400 });
  }
}
