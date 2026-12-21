import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { listarModelos } from "@/lib/whatsapp";
import { prisma } from "@/lib/prisma";
import { podeVer } from "@/lib/permissoes";
import { categoriaPermitida, MODELOS_POR_CONTATO_SEMANA } from "@/lib/travas-regras";
import { podeIniciar, modelosNaSemana } from "@/lib/travas";

export const dynamic = "force-dynamic";

/**
 * Os modelos aprovados na Meta (o que sai fora da janela de 24h). Só os de
 * UTILIDADE: marketing não sai pelo VittaConsult (trava contra banimento,
 * regra do VittaHub). Com ?c=<conversa>, diz ANTES se as travas deixam sair
 * pra esse cliente (sem gravar bloqueio), pra a tela avisar sem a pessoa tentar.
 */
export async function GET(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  let modelos: Awaited<ReturnType<typeof listarModelos>> = [];
  let erro: string | undefined;
  try {
    modelos = await listarModelos();
  } catch (e) {
    erro = (e as Error).message;
  }
  const uteis = modelos.filter((m) => categoriaPermitida(m.categoria));
  let travas: { ok: boolean; motivo: string | null; usadosSemana: number; limiteSemana: number } | null = null;
  const id = new URL(req.url).searchParams.get("c");
  if (id) {
    const c = await prisma.conversa.findUnique({ where: { id }, select: { responsavelId: true, setor: true, contato: { select: { id: true, waId: true, optOut: true } } } });
    if (c && podeVer(s, c)) {
      const v = await podeIniciar(c.contato, { simular: true });
      travas = { ok: v.ok, motivo: v.ok ? null : v.motivo, usadosSemana: await modelosNaSemana(c.contato.id), limiteSemana: MODELOS_POR_CONTATO_SEMANA };
    }
  }
  return NextResponse.json({ modelos: uteis, ocultos: modelos.length - uteis.length, travas, ...(erro ? { erro } : {}) });
}
