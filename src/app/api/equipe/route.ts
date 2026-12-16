import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Quem pode receber uma transferencia: so nome, cor e setores (nada de e-mail). */
export async function GET() {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const equipe = await prisma.usuario.findMany({ where: { ativo: true }, select: { id: true, nome: true, cor: true, papel: true, setores: true }, orderBy: { nome: "asc" } });
  return NextResponse.json({ equipe });
}
