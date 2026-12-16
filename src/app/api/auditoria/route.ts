import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { diaDaPessoa, panoramaDoDia } from "@/lib/auditoria-rica";
import { auditar } from "@/lib/auditoria";
import { hojeISO } from "@/lib/datas";

export const dynamic = "force-dynamic";

/** SÓ a direção: o dia de uma pessoa (?usuario=&dia=) ou o panorama de todo mundo (?dia=). Ler também fica na trilha. */
export async function GET(req: Request) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  if (!podeAdministrar(s.papel)) return NextResponse.json({ erro: "Só a direção" }, { status: 403 });
  const u = new URL(req.url);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("dia") ?? "") ? u.searchParams.get("dia")! : hojeISO();
  const usuario = u.searchParams.get("usuario");
  if (usuario) {
    const r = await diaDaPessoa(usuario, dia);
    if (!r) return NextResponse.json({ erro: "Pessoa não encontrada" }, { status: 404 });
    auditar(s.id, "abriu_auditoria", usuario, { dia }).catch(() => {});
    return NextResponse.json(r);
  }
  return NextResponse.json({ dia, pessoas: await panoramaDoDia(dia) });
}
