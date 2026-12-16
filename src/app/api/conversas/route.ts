import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { listarConversas, type Caixa } from "@/lib/conversas";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const u = new URL(req.url);
  const caixa = (u.searchParams.get("caixa") ?? "leads") as Caixa;
  const lista = await listarConversas(s, caixa, u.searchParams.get("q") ?? "");
  return NextResponse.json({ conversas: lista });
}
