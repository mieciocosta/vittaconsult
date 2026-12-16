import { LIMITE, cabe } from "@/lib/limites";
import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { podeEditarRespostas } from "@/lib/permissoes";
import { auditar } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

/** Respostas prontas: a equipe digita "/" na conversa e escolhe. */
export async function GET() {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const respostas = await prisma.respostaRapida.findMany({ orderBy: { atalho: "asc" } });
  return NextResponse.json({ respostas, podeEditar: podeEditarRespostas(s.papel) });
}

export async function POST(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  if (!podeEditarRespostas(s.papel)) return NextResponse.json({ erro: "Só a gestão e a supervisão mexem nas respostas prontas." }, { status: 403 });
  const b = (await req.json()) as { id?: string; atalho?: string; titulo?: string; texto?: string; setor?: "CONSULTAS" | "TERAPIAS" | null; apagar?: boolean };
  if (b.apagar && b.id) {
    await prisma.respostaRapida.delete({ where: { id: b.id } }).catch(() => null);
    await auditar(s.id, "apagou_resposta", b.id);
    return NextResponse.json({ ok: true });
  }
  const atalho = String(b.atalho ?? "").toLowerCase().replace(/^\/+/, "").replace(/[^a-z0-9-]/g, "").slice(0, LIMITE.atalho);
  const titulo = cabe(b.titulo, "tituloResposta");
  const texto = cabe(b.texto, "textoResposta");
  if (!atalho || !titulo || !texto) return NextResponse.json({ erro: "Preencha atalho, título e texto." }, { status: 400 });
  const dados = { atalho, titulo, texto, setor: b.setor ?? null };
  const r = b.id
    ? await prisma.respostaRapida.update({ where: { id: b.id }, data: dados })
    : await prisma.respostaRapida.upsert({ where: { atalho }, create: { ...dados, criadaPorId: s.id }, update: dados });
  await auditar(s.id, "salvou_resposta", r.id);
  return NextResponse.json({ resposta: r });
}
