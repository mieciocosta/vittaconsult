import { sessaoLiberada } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { podeVer } from "@/lib/permissoes";
import { paraMp3 } from "@/lib/audio";
import { auditar } from "@/lib/auditoria";
import { paraBytes } from "@/lib/conversas";

export const dynamic = "force-dynamic";

/**
 * Foto, audio, video e documento saem por aqui, um por vez, so pra quem pode
 * ver a conversa. Cache privado de 1 dia: a mesma midia nao baixa duas vezes.
 *
 * ?como=mp3: o audio do cliente vem em ogg/opus, que o Safari do iPhone nem
 * sempre toca; o servidor converte uma vez e guarda a versao derivada.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await sessaoLiberada();
  if (!s) return new Response("Entre de novo", { status: 401 });
  const { id } = await ctx.params;
  const m = await prisma.midia.findUnique({ where: { id }, include: { mensagens: { select: { conversaId: true, conversa: { select: { responsavelId: true, setor: true } } }, take: 1 } } });
  if (!m) return new Response("Não encontrada", { status: 404 });
  // midia de mensagem: so quem ve a conversa. Arte de anuncio (sem mensagem) e conteudo do ANUNCIO, nao do cliente: basta a sessao.
  const msg = m.mensagens[0];
  if (msg && !podeVer(s, msg.conversa)) return new Response("Sem acesso", { status: 403 });

  let dados: Buffer = Buffer.from(m.dados);
  let mime = m.mime;
  const como = new URL(req.url).searchParams.get("como");
  if (como === "mp3" && mime.startsWith("audio/") && mime !== "audio/mpeg") {
    const derivada = await prisma.midia.findFirst({ where: { derivadaDe: m.id, mime: "audio/mpeg" } });
    if (derivada) dados = Buffer.from(derivada.dados);
    else {
      dados = await paraMp3(dados);
      await prisma.midia.create({ data: { mime: "audio/mpeg", nome: "audio.mp3", tamanho: dados.length, dados: paraBytes(dados), derivadaDe: m.id } }).catch(() => null);
    }
    mime = "audio/mpeg";
  }
  // a trilha guarda QUAL midia (o id, pra direcao ver a imagem/ouvir o audio na Auditoria), nunca o conteudo
  auditar(s.id, msg ? "abriu_midia" : "abriu_arte", msg?.conversaId ?? null, { tipo: mime.split("/")[0], midiaId: m.id, mime }).catch(() => {});
  const nome = encodeURIComponent(m.nome ?? "arquivo");
  const baixar = new URL(req.url).searchParams.get("baixar") === "1";
  return new Response(new Uint8Array(dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength) as ArrayBuffer), {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(dados.length),
      "Cache-Control": "private, max-age=86400",
      "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename*=UTF-8''${nome}`,
      "Accept-Ranges": "bytes",
    },
  });
}
