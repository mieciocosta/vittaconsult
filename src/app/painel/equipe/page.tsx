import { notFound } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { TituloSecao } from "@/components/ui";
import Equipe from "./equipe";

export const metadata = { title: "Equipe" };

export default async function PaginaEquipe() {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) notFound();
  const equipe = await prisma.usuario.findMany({
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
    select: { id: true, nome: true, email: true, papel: true, setores: true, cor: true, ativo: true, senhaTrocadaEm: true, emailVittamed: true, criadoEm: true, _count: { select: { conversas: true } } },
  });
  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Equipe" descricao="Quem entra no VittaConsult, com que papel e em que setor. A senha provisória aparece uma vez; cada pessoa cria a própria no primeiro acesso." />
      <Equipe euId={s.id} equipe={equipe.map((u) => ({ ...u, criadoEm: u.criadoEm.toISOString(), senhaTrocada: !!u.senhaTrocadaEm, conversas: u._count.conversas }))} />
    </main>
  );
}
