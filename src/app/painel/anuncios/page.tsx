import { notFound } from "next/navigation";
import Link from "next/link";
import { exigirSessao } from "@/lib/auth";
import { auditar } from "@/lib/auditoria";
import { podeVerNumeros } from "@/lib/permissoes";
import { TituloSecao } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { apiDeAnunciosLigada, assuntoDoAnuncio, diagnosticoAnuncios } from "@/lib/anuncios";

export const metadata = { title: "Anúncios vs Leads" };
export const dynamic = "force-dynamic";

const PERIODOS: Record<string, number> = { "7": 7, "30": 30, "90": 90 };
// fora do componente: a regra de pureza do React 19 nao aceita Date.now() na renderizacao
const desdeDias = (dias: number) => new Date(Date.now() - dias * 86400000);

/**
 * 📊 De qual anúncio veio cada lead (gestão): por anúncio, quantos clientes
 * chegaram no período, quantos a clínica já respondeu, quantos estão esperando
 * e quantos têm dona, com a arte. Só contagens, nunca nome nem telefone.
 */
export default async function PaginaAnuncios({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const s = await exigirSessao();
  auditar(s.id, "abriu_anuncios").catch(() => {});
  if (!podeVerNumeros(s.papel)) notFound();
  const { p } = await searchParams;
  const dias = PERIODOS[p ?? "30"] ?? 30;
  const desde = desdeDias(dias);
  const toques = await prisma.anuncioToque.findMany({
    where: { quando: { gte: desde } },
    select: { anuncioId: true, titulo: true, texto: true, fotoId: true, contatoId: true, quando: true, contato: { select: { conversas: { select: { responsavelId: true, ultimaDirecao: true, primeiraRespostaEm: true, status: true }, take: 1 } } } },
    orderBy: { quando: "desc" },
  });
  const metas = await prisma.anuncio.findMany({ where: { adId: { in: [...new Set(toques.map((t) => t.anuncioId).filter((x): x is string => !!x))] } } });
  const diag = await diagnosticoAnuncios();

  type Linha = { chave: string; anuncioId: string | null; nome: string; tema: string | null; fotoId: string | null; cliques: number; clientes: Set<string>; respondidos: number; esperando: number; comDona: number; ultimo: Date };
  const porAnuncio = new Map<string, Linha>();
  for (const t of toques) {
    const chave = t.anuncioId ?? `t:${t.titulo ?? "sem título"}`;
    const m = metas.find((x) => x.adId === t.anuncioId);
    let l = porAnuncio.get(chave);
    if (!l) {
      l = { chave, anuncioId: t.anuncioId, nome: m?.nome ?? t.titulo ?? (t.anuncioId ? `anúncio ${t.anuncioId}` : "Sem identificação"), tema: assuntoDoAnuncio(m?.nome, m?.titulo, m?.legenda, m?.campanha, t.titulo, t.texto).tema, fotoId: t.fotoId ?? m?.fotoId ?? null, cliques: 0, clientes: new Set(), respondidos: 0, esperando: 0, comDona: 0, ultimo: t.quando };
      porAnuncio.set(chave, l);
    }
    l.cliques++;
    if (!l.fotoId && t.fotoId) l.fotoId = t.fotoId;
    if (!l.clientes.has(t.contatoId)) {
      l.clientes.add(t.contatoId);
      const c = t.contato.conversas[0];
      if (c?.primeiraRespostaEm) l.respondidos++;
      if (c?.ultimaDirecao === "ENTRADA" && c.status === "ABERTA") l.esperando++;
      if (c?.responsavelId) l.comDona++;
    }
  }
  const linhas = [...porAnuncio.values()].sort((a, b) => b.clientes.size - a.clientes.size || b.cliques - a.cliques);
  const totalClientes = new Set(toques.map((t) => t.contatoId)).size;

  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Anúncios vs Leads" descricao="De qual anúncio veio cada cliente, pelo clique que o WhatsApp confirma. Só contagens." acao={<div className="flex gap-1.5">{Object.keys(PERIODOS).map((k) => <Link key={k} href={`/painel/anuncios?p=${k}`} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${String(dias) === k ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>{k} dias</Link>)}</div>} />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[["Clientes que vieram de anúncio", totalClientes], ["Cliques", toques.length], ["Cliques nas últimas 24 h", diag.cliques24h], ["Anúncios diferentes", linhas.length]].map(([r, v]) => (
          <div key={String(r)} className="cartao px-3 py-2.5">
            <span className="text-[22px] font-bold leading-none tabular-nums text-carvao-900">{v}</span>
            <span className="mt-1 block text-[12px] font-semibold text-carvao-600">{r}</span>
          </div>
        ))}
      </div>
      {!apiDeAnunciosLigada() ? <p className="mb-4 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">Sem a API de anúncios, cada linha mostra só o que o clique trouxe (título e arte). Pra ver nome do anúncio, conjunto, campanha e legenda, a direção cria <code className="rounded bg-preenche px-1">META_ADS_READ_TOKEN</code> (permissão ads_read) nas Variables do Railway.</p> : null}
      {linhas.length === 0 ? (
        <p className="cartao p-6 text-center text-[14px] text-carvao-500">Nenhum clique de anúncio nos últimos {dias} dias. Os cliques aparecem quando a campanha de clique pro WhatsApp aponta pro número da API oficial.</p>
      ) : (
        <ul className="grid gap-2">
          {linhas.map((l) => (
            <li key={l.chave} className="cartao flex items-center gap-3 px-4 py-3" data-testid="anuncio-linha">
              {l.fotoId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/midia/${l.fotoId}`} alt="" className="h-16 w-16 shrink-0 rounded-xl bg-preenche object-cover" />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-preenche text-[11px] text-carvao-400">sem arte</div>
              )}
              <div className="min-w-0 flex-1 basis-[180px]">
                <p className="truncate text-[15px] font-semibold text-carvao-900">{l.nome}</p>
                <p className="break-words text-[12px] text-carvao-500">{l.tema ? `fala sobre ${l.tema}` : "assunto não identificado"}{l.anuncioId ? ` · id ${l.anuncioId}` : ""}</p>
              </div>
              {/* no celular os números descem pra linha de baixo, em vez de espremer a página */}
              <div className="grid basis-full grid-cols-4 gap-3 text-center sm:basis-auto sm:shrink-0">
                {[["clientes", l.clientes.size], ["respondidos", l.respondidos], ["esperando", l.esperando], ["com dona", l.comDona]].map(([r, v]) => (
                  <div key={String(r)}>
                    <span className="block text-[18px] font-bold tabular-nums text-carvao-900">{v}</span>
                    <span className="text-[11px] text-carvao-500">{r}</span>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
