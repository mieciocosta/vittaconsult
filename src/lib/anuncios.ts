import "server-only";
import { prisma } from "./prisma";
import { paraBytes } from "./conversas";
import type { Entrada } from "./conversas";

/**
 * 📣 ANÚNCIO DE ORIGEM COM A ARTE (16/12, etapa escolhida pelo dono; licoes do
 * VittaHub de 21/10, 22/10, 09/11, 10/11 e 20/11).
 *
 * - Cada clique num anuncio "clique pro WhatsApp" vira uma linha em
 *   anuncio_toques (o referral so vem na 1a mensagem depois do clique; reenvio
 *   da Meta nao duplica, pelo waMsgId). O PRIMEIRO anuncio fica no contato e
 *   nunca e sobrescrito; o ultimo em anuncioUltimoId; anuncioToques conta.
 * - A ARTE e baixada na hora (o link da Meta expira) e mora em `midias`, como
 *   toda midia: nunca na lista nem no tempo real (licao dos US$ 162).
 * - Com META_ADS_READ_TOKEN (ads_read na conta de anuncios; a direcao cria no
 *   Railway, nunca no chat) a API de anuncios conta o nome do anuncio, conjunto,
 *   campanha, titulo e LEGENDA, e a arte quando o clique nao trouxe (video sem
 *   capa, link expirado). Guardado em `anuncios` (acerto 7 dias, erro 6 h). Sem
 *   o token fica so o que o clique trouxe. Conteudo do ANUNCIO, nunca do cliente.
 * - O assunto do anuncio sai de regra FIXA de palavras (sem IA): e o que a
 *   tela usa pra dizer "o cliente veio pelo anuncio que fala sobre X".
 */

const tokenAds = () => String(process.env.META_ADS_READ_TOKEN ?? "").trim();
export const apiDeAnunciosLigada = () => tokenAds().length > 20;
const GRAPH = () => String(process.env.META_GRAPH_BASE ?? "https://graph.facebook.com").replace(/\/+$/, "") + "/v21.0";
const MAX_FOTO = 6 * 1048576;

/** Baixa a arte do clique (ou do criativo). Nunca derruba o webhook: falhou = sem foto. */
export async function baixarArte(url: string | null | undefined): Promise<{ buf: Buffer; mime: string } | null> {
  // so https (a Meta); http apenas em localhost, pro teste local servir a arte
  if (!url || !/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/i.test(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const mime = (r.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!/^image\//.test(mime)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > MAX_FOTO) return null;
    return { buf, mime };
  } catch {
    return null;
  }
}

async function guardarFoto(foto: { buf: Buffer; mime: string } | null | undefined, nome: string) {
  if (!foto) return null;
  const m = await prisma.midia.create({ data: { mime: foto.mime, nome, tamanho: foto.buf.length, dados: paraBytes(foto.buf) }, select: { id: true } });
  return m.id;
}

type ContatoMin = { id: string; anuncioId: string | null; anuncioTitulo: string | null };

/** O clique chegou: registra o toque, guarda o 1o anuncio no contato e a arte. */
export async function registrarToque(contato: ContatoMin, e: Entrada) {
  const a = e.anuncio;
  if (!a) return;
  if (e.waId && (await prisma.anuncioToque.findUnique({ where: { waMsgId: e.waId }, select: { id: true } }))) return;
  const fotoId = await guardarFoto(a.foto, `anuncio-${a.id ?? "sem-id"}`).catch(() => null);
  const mensagem = e.tipo === "TEXTO" ? (e.texto ?? null) : null;
  const quando = e.quando ?? new Date();
  await prisma.anuncioToque.create({ data: { contatoId: contato.id, anuncioId: a.id, titulo: a.titulo, texto: a.texto, url: a.url, tipo: a.tipo ?? null, ctwaClid: a.ctwaClid, mensagem, waMsgId: e.waId, fotoId, quando } });
  const primeiro = !contato.anuncioId && !contato.anuncioTitulo;
  await prisma.contato.update({
    where: { id: contato.id },
    data: {
      anuncioToques: { increment: 1 },
      anuncioUltimoId: a.id,
      anuncioUltimoEm: quando,
      ...(primeiro ? { anuncioId: a.id, anuncioTitulo: a.titulo, anuncioTexto: a.texto, anuncioUrl: a.url, ctwaClid: a.ctwaClid, anuncioEm: quando, anuncioTipo: a.tipo ?? null, anuncioMensagem: mensagem, anuncioFotoId: fotoId } : {}),
      // o 1o clique nao trouxe a arte e este trouxe: aproveita (e conteudo do anuncio, nao do cliente)
      ...(!primeiro && fotoId ? { anuncioFotoId: fotoId } : {}),
    },
  });
  if (a.id) completarAnuncio(a.id).catch(() => {});
}

/* ─── API de anuncios da Meta ───────────────────────────────────────────── */

type Criativo = { title?: string; body?: string; image_url?: string; thumbnail_url?: string; object_story_spec?: { link_data?: { message?: string; name?: string; picture?: string }; video_data?: { message?: string; title?: string; image_url?: string } }; asset_feed_spec?: { bodies?: { text?: string }[]; titles?: { text?: string }[] } };

async function graphAds<T>(caminho: string): Promise<T | { error: { message?: string; code?: number } }> {
  const r = await fetch(`${GRAPH()}${caminho}${caminho.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(tokenAds())}`, { signal: AbortSignal.timeout(15000) });
  return (await r.json().catch(() => ({ error: { message: `resposta ${r.status}` } }))) as T;
}

/** Nome, conjunto, campanha, legenda e arte do anuncio, pela API de anuncios (cache 7 dias; erro 6 h). */
export async function completarAnuncio(adId: string, { forcar = false } = {}) {
  if (!apiDeAnunciosLigada() || !/^\d{6,}$/.test(adId)) return null;
  const atual = await prisma.anuncio.findUnique({ where: { adId } });
  const agora = Date.now();
  if (!forcar && atual) {
    if (atual.atualizadoEm && agora - atual.atualizadoEm.getTime() < 7 * 86400000) return atual;
    if (atual.erroEm && agora - atual.erroEm.getTime() < 6 * 3600000) return atual;
  }
  const r = await graphAds<{ name?: string; status?: string; effective_status?: string; adset?: { name?: string }; campaign?: { name?: string }; creative?: { id?: string } }>(`/${adId}?fields=name,status,effective_status,adset{name},campaign{name},creative{id}`);
  if ("error" in r) {
    const erro = String(r.error?.message ?? "erro").slice(0, 200);
    return prisma.anuncio.upsert({ where: { adId }, create: { adId, erro, erroEm: new Date() }, update: { erro, erroEm: new Date() } });
  }
  let titulo: string | null = null, legenda: string | null = null, fotoId: string | null = atual?.fotoId ?? null;
  const criativoId = r.creative?.id ?? null;
  if (criativoId) {
    const c = await graphAds<Criativo>(`/${criativoId}?fields=title,body,image_url,thumbnail_url,object_story_spec,asset_feed_spec&thumbnail_width=720&thumbnail_height=720`);
    if (!("error" in c)) {
      titulo = c.title ?? c.object_story_spec?.link_data?.name ?? c.object_story_spec?.video_data?.title ?? c.asset_feed_spec?.titles?.[0]?.text ?? null;
      legenda = c.body ?? c.object_story_spec?.link_data?.message ?? c.object_story_spec?.video_data?.message ?? c.asset_feed_spec?.bodies?.[0]?.text ?? null;
      if (!fotoId) {
        const foto = await baixarArte(c.image_url ?? c.object_story_spec?.video_data?.image_url ?? c.object_story_spec?.link_data?.picture ?? c.thumbnail_url ?? null);
        fotoId = await guardarFoto(foto, `criativo-${adId}`).catch(() => null);
      }
    }
  }
  const dados = { nome: r.name ?? null, conjunto: r.adset?.name ?? null, campanha: r.campaign?.name ?? null, status: r.effective_status ?? r.status ?? null, titulo, legenda, fotoId, criativoId, atualizadoEm: new Date(), erro: null, erroEm: null };
  return prisma.anuncio.upsert({ where: { adId }, create: { adId, ...dados }, update: dados });
}

/** Vai buscando, um por vez, o que falta dos anuncios que ja trouxeram cliente (1 vez por boot e a cada 2 h). */
export async function completarCriativos(max = 30) {
  if (!apiDeAnunciosLigada()) return 0;
  const ids = await prisma.anuncioToque.groupBy({ by: ["anuncioId"], where: { anuncioId: { not: null } }, _count: { _all: true }, orderBy: { _count: { anuncioId: "desc" } }, take: max });
  let n = 0;
  for (const g of ids) {
    if (!g.anuncioId) continue;
    const a = await completarAnuncio(g.anuncioId).catch(() => null);
    if (a?.atualizadoEm) n++;
    await new Promise((r) => setTimeout(r, 300));
  }
  return n;
}

let relogioAds: ReturnType<typeof setInterval> | null = null;
export function iniciarAnuncios() {
  if (relogioAds || !apiDeAnunciosLigada()) return;
  setTimeout(() => completarCriativos().catch(() => {}), 45000);
  relogioAds = setInterval(() => completarCriativos().catch(() => {}), 2 * 3600000);
}

/* ─── O assunto do anuncio (regra fixa) ─────────────────────────────────── */

export type Area = "CONSULTAS" | "TERAPIAS" | null;
const TEMAS: { re: RegExp; tema: string; area: Area }[] = [
  { re: /neuropsic/i, tema: "avaliação neuropsicológica", area: "CONSULTAS" },
  { re: /\btea\b|autis/i, tema: "TEA (autismo)", area: "TERAPIAS" },
  { re: /\btdah\b|d[ée]ficit de aten/i, tema: "TDAH", area: "CONSULTAS" },
  { re: /neuroped/i, tema: "neuropediatra", area: "CONSULTAS" },
  { re: /psiquiat/i, tema: "psiquiatria", area: "CONSULTAS" },
  { re: /\baba\b/i, tema: "terapia ABA", area: "TERAPIAS" },
  { re: /fono/i, tema: "fonoaudiologia", area: "TERAPIAS" },
  { re: /terapia ocupacional|\bt\.?o\.?\b/i, tema: "terapia ocupacional", area: "TERAPIAS" },
  { re: /psicoped/i, tema: "psicopedagogia", area: "TERAPIAS" },
  { re: /psic[oó]log/i, tema: "psicologia", area: "TERAPIAS" },
  { re: /fisioterap/i, tema: "fisioterapia", area: "TERAPIAS" },
  { re: /nutri/i, tema: "nutrição", area: "CONSULTAS" },
  { re: /dermat/i, tema: "dermatologia", area: "CONSULTAS" },
  { re: /pediatr/i, tema: "pediatria", area: "CONSULTAS" },
  { re: /atraso (de|na) fala|fala pouco|n[ãa]o fala/i, tema: "atraso de fala", area: "TERAPIAS" },
  { re: /terapia|sess[õo]es|plano terap/i, tema: "terapias", area: "TERAPIAS" },
  { re: /consulta|m[ée]dic/i, tema: "consultas", area: "CONSULTAS" },
];
export function assuntoDoAnuncio(...textos: (string | null | undefined)[]): { tema: string | null; area: Area } {
  const t = textos.filter(Boolean).join(" \n ");
  for (const x of TEMAS) if (x.re.test(t)) return { tema: x.tema, area: x.area };
  return { tema: null, area: null };
}

/* ─── O que a conversa mostra ───────────────────────────────────────────── */

export type AnuncioDaConversa = {
  anuncioId: string | null;
  titulo: string | null;
  texto: string | null;
  url: string | null;
  tipo: string | null;
  mensagem: string | null;
  fotoId: string | null;
  em: string | null;
  toques: number;
  ultimoEm: string | null;
  meta: { nome: string | null; conjunto: string | null; campanha: string | null; titulo: string | null; legenda: string | null; status: string | null } | null;
  assunto: { tema: string | null; area: Area };
  cliques: { quando: string; anuncioId: string | null; titulo: string | null; nome: string | null }[];
};

export async function anuncioDaConversa(contatoId: string): Promise<AnuncioDaConversa | null> {
  const c = await prisma.contato.findUnique({ where: { id: contatoId }, select: { anuncioId: true, anuncioTitulo: true, anuncioTexto: true, anuncioUrl: true, anuncioTipo: true, anuncioMensagem: true, anuncioFotoId: true, anuncioEm: true, anuncioToques: true, anuncioUltimoEm: true } });
  if (!c || (!c.anuncioId && !c.anuncioTitulo)) return null;
  const cliques = await prisma.anuncioToque.findMany({ where: { contatoId }, orderBy: { quando: "desc" }, take: 5, select: { quando: true, anuncioId: true, titulo: true, fotoId: true } });
  const ids = [...new Set([c.anuncioId, ...cliques.map((t) => t.anuncioId)].filter((x): x is string => !!x))];
  const metas = ids.length ? await prisma.anuncio.findMany({ where: { adId: { in: ids } } }) : [];
  const meta = metas.find((m) => m.adId === c.anuncioId) ?? null;
  // sem a arte do 1o clique: a do criativo, ou a de outro clique do mesmo anuncio
  const fotoId = c.anuncioFotoId ?? meta?.fotoId ?? cliques.find((t) => t.fotoId)?.fotoId ?? null;
  return {
    anuncioId: c.anuncioId,
    titulo: c.anuncioTitulo,
    texto: c.anuncioTexto,
    url: c.anuncioUrl,
    tipo: c.anuncioTipo,
    mensagem: c.anuncioMensagem,
    fotoId,
    em: c.anuncioEm?.toISOString() ?? null,
    toques: c.anuncioToques,
    ultimoEm: c.anuncioUltimoEm?.toISOString() ?? null,
    meta: meta ? { nome: meta.nome, conjunto: meta.conjunto, campanha: meta.campanha, titulo: meta.titulo, legenda: meta.legenda, status: meta.status } : null,
    assunto: assuntoDoAnuncio(meta?.nome, meta?.titulo, meta?.legenda, meta?.campanha, meta?.conjunto, c.anuncioTitulo, c.anuncioTexto, c.anuncioMensagem),
    cliques: cliques.map((t) => ({ quando: t.quando.toISOString(), anuncioId: t.anuncioId, titulo: t.titulo, nome: metas.find((m) => m.adId === t.anuncioId)?.nome ?? null })),
  };
}

/** Diagnostico (tela WhatsApp): cliques em 24 h e 7 dias, anuncios diferentes, API ligada. */
export async function diagnosticoAnuncios() {
  const agora = Date.now();
  const [d1, d7, anuncios, comFoto] = await Promise.all([
    prisma.anuncioToque.count({ where: { quando: { gte: new Date(agora - 86400000) } } }),
    prisma.anuncioToque.count({ where: { quando: { gte: new Date(agora - 7 * 86400000) } } }),
    prisma.anuncioToque.groupBy({ by: ["anuncioId"], where: { quando: { gte: new Date(agora - 30 * 86400000) } } }),
    prisma.contato.count({ where: { anuncioFotoId: { not: null } } }),
  ]);
  return { cliques24h: d1, cliques7d: d7, anuncios30d: anuncios.length, contatosComArte: comFoto, apiLigada: apiDeAnunciosLigada() };
}
