import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { contarCaixas } from "@/lib/conversas";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  return NextResponse.json(await contarCaixas(s));
}
