import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * As ESCOLHAS do Cartão de agendamento (UX, 16/12: "tocar em vez de digitar"):
 * serviços, profissionais e horários que a clínica usa de verdade, lidos do que
 * o VittaMed já sincronizou (atendimentos dos últimos 180 dias e profissionais
 * ativos). Só nomes: nada de paciente, telefone ou dinheiro. Vazio quando a
 * ponte ainda não trouxe nada: a tela cai nos padrões.
 */
const PADRAO_SERVICOS = ["Consulta", "Retorno", "Sessão de terapia", "Avaliação neuropsicológica"];
export async function GET() {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const desde = new Date(Date.now() - 180 * 86400000);
  const [ats, profs] = await Promise.all([
    prisma.atendimento.findMany({ where: { dia: { gte: desde } }, select: { nomeTipo: true, especialidade: true, hora: true }, take: 5000 }),
    prisma.profissional.findMany({ where: { ativo: true }, select: { id: true, nome: true, especialidades: true, perfil: true }, orderBy: { nome: "asc" } }),
  ]);
  const conta = (xs: string[]) => {
    const m = new Map<string, number>();
    for (const x of xs) if (x) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  };
  // "Consulta" + "Neuropediatria" = "Consulta de Neuropediatria"; mas "Avaliação neuropsicológica" já diz tudo
  const nomeDe = (a: { nomeTipo: string; especialidade: string | null }) => {
    const esp = (a.especialidade ?? "").trim();
    if (!esp || /\b(sess|terapia)/i.test(a.nomeTipo) || a.nomeTipo.toLowerCase().includes(esp.toLowerCase()) || esp.toLowerCase().includes(a.nomeTipo.toLowerCase())) return a.nomeTipo.trim();
    return `${a.nomeTipo} de ${esp}`.trim();
  };
  const servicos = conta(ats.map(nomeDe));
  for (const p of PADRAO_SERVICOS) if (!servicos.some((x) => x.toLowerCase().startsWith(p.toLowerCase()))) servicos.push(p);
  const horarios = conta(ats.map((a) => a.hora).filter((h) => /^\d{1,2}:\d{2}$/.test(h)).map((h) => h.padStart(5, "0")));
  return NextResponse.json({
    servicos: servicos.slice(0, 12),
    profissionais: profs.map((p) => ({ id: p.id, nome: p.nome, especialidade: p.especialidades[0] ?? p.perfil ?? "" })),
    horarios: horarios.slice(0, 10).sort(),
  });
}
