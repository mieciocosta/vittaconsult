import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { linkFichaVittamed, pedirAcesso, pontePronta } from "@/lib/vittamed";
import { auditar } from "@/lib/auditoria";
import { urlPublica } from "@/lib/url-publica";

export const dynamic = "force-dynamic";

/* GET /api/ficha/:pacienteId → abre a ficha no VittaMed JÁ LOGADA (pedido do
   master, 16/12: "quando eu clicar na ficha, ele já tem que logar
   automaticamente no VittaMed"). O servidor daqui pede o bilhete ao VittaMed
   com o e-mail de quem está logado e manda o navegador pra URL de entrada.
   Se não der (sem conta lá com o mesmo e-mail, token da ponte diferente,
   VittaMed fora do ar), NÃO manda em silêncio pro login de lá: mostra a tela
   /painel/ficha com o MOTIVO e o link comum, pra direção saber o que acertar. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  const origem = urlPublica(req); // nunca o endereço interno do Railway (0.0.0.0:8080)
  if (!s) return NextResponse.redirect(new URL("/login", origem));
  const { id } = await ctx.params;
  const p = await prisma.paciente.findUnique({ where: { id }, select: { externoId: true } });
  if (!p?.externoId) return NextResponse.json({ erro: "Este paciente não veio do VittaMed." }, { status: 404 });
  const comum = linkFichaVittamed(p.externoId);
  if (!comum || !pontePronta()) return NextResponse.json({ erro: "A ponte com o VittaMed não está configurada." }, { status: 503 });
  // o login no VittaMed é o CPF (ou um e-mail de lá): a direção liga as contas em Equipe ("Login no VittaMed"); vazio = o e-mail daqui
  const eu = await prisma.usuario.findUnique({ where: { id: s.id }, select: { emailVittamed: true } });
  const guardado = (eu?.emailVittamed ?? "").trim().toLowerCase();
  const emailLa = (guardado.includes("@") ? guardado : guardado.replace(/\D/g, "")) || s.email;
  const r = await pedirAcesso(emailLa, `/pacientes/${p.externoId}`);
  const motivo = r.ok ? null : "erro" in r ? r.erro : r.aviso;
  await auditar(s.id, "abriu_ficha_vittamed", id, { logado: r.ok, motivo, outroEmail: emailLa !== s.email });
  await prisma.configuracao.upsert({ where: { chave: "ponte_ficha_ultima" }, create: { chave: "ponte_ficha_ultima", valor: { quando: new Date().toISOString(), ok: r.ok, motivo } }, update: { valor: { quando: new Date().toISOString(), ok: r.ok, motivo } } }).catch(() => null);
  if (r.ok) return NextResponse.redirect(r.dados.url, 302);
  const u = new URL("/painel/ficha", origem);
  u.searchParams.set("m", String(motivo ?? "").slice(0, 300));
  u.searchParams.set("l", `${comum}?origem=vittaconsult`);
  return NextResponse.redirect(u, 302);
}
