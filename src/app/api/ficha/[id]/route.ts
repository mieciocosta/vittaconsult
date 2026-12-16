import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { linkFichaVittamed, pedirAcesso, pontePronta } from "@/lib/vittamed";
import { auditar } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

/* GET /api/ficha/:pacienteId → abre a ficha no VittaMed JÁ LOGADA (pedido do
   master, 16/12: "quando eu clicar na ficha, ele já tem que logar
   automaticamente no VittaMed"). O servidor daqui pede o bilhete ao VittaMed
   com o e-mail de quem está logado e manda o navegador pra URL de entrada.
   Sem conta lá com o mesmo e-mail, cai na ficha comum (o VittaMed pede o
   login dele) e a pessoa vê o aviso na tela de lá. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.redirect(new URL("/login", process.env.APP_URL || "http://localhost:3000"));
  const { id } = await ctx.params;
  const p = await prisma.paciente.findUnique({ where: { id }, select: { externoId: true } });
  if (!p?.externoId) return NextResponse.json({ erro: "Este paciente não veio do VittaMed." }, { status: 404 });
  const comum = linkFichaVittamed(p.externoId);
  if (!comum || !pontePronta()) return NextResponse.json({ erro: "A ponte com o VittaMed não está configurada." }, { status: 503 });
  const r = await pedirAcesso(s.email, `/pacientes/${p.externoId}`);
  await auditar(s.id, "abriu_ficha_vittamed", id, { logado: r.ok });
  // sem conta lá, ou a ponte tropeçou: a ficha abre do jeito comum (o VittaMed pede o login dele)
  return NextResponse.redirect(r.ok ? r.dados.url : `${comum}?origem=vittaconsult`, 302);
}
