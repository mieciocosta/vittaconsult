import { LIMITE } from "@/lib/limites";
import { NextResponse } from "next/server";
import { sessaoLiberada } from "@/lib/auth";
import { enviarMensagem, type Envio } from "@/lib/conversas";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const TIPOS = new Set(["IMAGEM", "AUDIO", "VIDEO", "DOCUMENTO"]);

/**
 * A equipe manda uma mensagem. JSON = texto, nota interna ou modelo;
 * multipart = arquivo (audio gravado, foto, video, PDF) com legenda opcional.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return NextResponse.json({ erro: "Entre de novo" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    let envio: Envio;
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const fd = await req.formData();
      const arq = fd.get("arquivo");
      const tipo = String(fd.get("tipo") ?? "");
      if (!(arq instanceof File) || !TIPOS.has(tipo)) return NextResponse.json({ erro: "Arquivo ou tipo inválido" }, { status: 400 });
      const buf = Buffer.from(await arq.arrayBuffer());
      if (!buf.length) return NextResponse.json({ erro: "Arquivo vazio" }, { status: 400 });
      envio = {
        tipo: tipo as "IMAGEM",
        buf,
        mime: arq.type || "application/octet-stream",
        nome: arq.name || "arquivo",
        legenda: String(fd.get("legenda") ?? "").slice(0, LIMITE.mensagem) || null,
        respostaA: String(fd.get("respostaA") ?? "") || null,
      };
    } else {
      const b = (await req.json()) as Envio;
      if (b.tipo === "TEXTO" || b.tipo === "NOTA") envio = { ...b, texto: String(b.texto ?? "").slice(0, b.tipo === "NOTA" ? LIMITE.nota : LIMITE.mensagem) };
      else if (b.tipo === "MODELO") envio = { tipo: "MODELO", nome: String(b.nome), parametros: Array.isArray(b.parametros) ? b.parametros.slice(0, 10).map((x: unknown) => String(x).slice(0, LIMITE.variavelModelo)) : [] };
      else return NextResponse.json({ erro: "Tipo inválido" }, { status: 400 });
    }
    const m = await enviarMensagem(s, id, envio);
    return NextResponse.json({ mensagem: m });
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 400 });
  }
}
