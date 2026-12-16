import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { listarPotenciais } from "@/lib/potenciais";

export const dynamic = "force-dynamic";

/** A lista de Clientes em Potencial de quem pede (mesma régua de quem vê). */
export async function GET(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const comTirados = new URL(req.url).searchParams.get("tirados") === "1";
  return NextResponse.json(await listarPotenciais(s, { comTirados }));
}
