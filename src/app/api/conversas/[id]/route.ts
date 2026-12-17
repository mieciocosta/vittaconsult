import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { abrirConversa, assumir, transferir, mudarSetor, resolver, renomearContato, marcarPotencial, mudarEtapa, paraTela } from "@/lib/conversas";
import type { Setor } from "@/generated/prisma/enums";
import { familiaDoTelefone } from "@/lib/sincronizar";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const { id } = await ctx.params;
  const r = await abrirConversa(s, id);
  if (!r) return NextResponse.json({ erro: "Conversa não encontrada" }, { status: 404 });
  // quem e o paciente por tras deste telefone (vem do VittaMed; falhou = sem familia, a conversa abre igual)
  const { waId, ...resto } = r;
  const familia = await familiaDoTelefone(waId).catch(() => ({ pacientes: [] }));
  return NextResponse.json({ ...resto, familia });
}

type Acao =
  | { acao: "assumir" }
  | { acao: "transferir"; paraId: string | null; recado?: string }
  | { acao: "setor"; setor: Setor | null }
  | { acao: "resolver"; resolvida: boolean }
  | { acao: "renomear"; nome: string }
  | { acao: "potencial"; fora: boolean }
  | { acao: "etapa"; etapa: string | null };

/** As acoes de gestao da conversa. Cada uma refaz a pergunta da permissao no servidor. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const { id } = await ctx.params;
  const a = (await req.json()) as Acao;
  try {
    let c;
    if (a.acao === "assumir") c = await assumir(s, id);
    else if (a.acao === "transferir") c = await transferir(s, id, a.paraId, a.recado);
    else if (a.acao === "setor") c = await mudarSetor(s, id, a.setor);
    else if (a.acao === "resolver") c = await resolver(s, id, a.resolvida);
    else if (a.acao === "renomear") c = await renomearContato(s, id, a.nome);
    else if (a.acao === "potencial") c = await marcarPotencial(s, id, a.fora);
    else if (a.acao === "etapa") c = await mudarEtapa(s, id, a.etapa);
    else return NextResponse.json({ erro: "Ação desconhecida" }, { status: 400 });
    return NextResponse.json({ conversa: c ? paraTela(c, s) : null });
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 400 });
  }
}
