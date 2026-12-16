import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { listarModelos } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** Os modelos aprovados na Meta (o que sai fora da janela de 24h). */
export async function GET() {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  try {
    return NextResponse.json({ modelos: await listarModelos() });
  } catch (e) {
    return NextResponse.json({ modelos: [], erro: (e as Error).message });
  }
}
