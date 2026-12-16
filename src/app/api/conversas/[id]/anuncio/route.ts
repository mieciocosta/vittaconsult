import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { podeVer } from "@/lib/permissoes";
import { anuncioDaConversa } from "@/lib/anuncios";

export const dynamic = "force-dynamic";

/** O anúncio que trouxe o cliente desta conversa (mesma régua de quem vê). A arte vem por /api/midia/:fotoId. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const { id } = await ctx.params;
  const c = await prisma.conversa.findUnique({ where: { id }, select: { contatoId: true, responsavelId: true, setor: true } });
  if (!c || !podeVer(s, c)) return NextResponse.json({ erro: "Conversa não encontrada" }, { status: 404 });
  return NextResponse.json({ anuncio: await anuncioDaConversa(c.contatoId) });
}
