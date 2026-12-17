import { notFound } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { TituloSecao } from "@/components/ui";
import Equipe from "./equipe";
import { pontePronta } from "@/lib/vittamed";

export const metadata = { title: "Equipe" };

export default async function PaginaEquipe() {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) notFound();
  const equipe = await prisma.usuario.findMany({
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
    select: { id: true, nome: true, email: true, papel: true, setores: true, cor: true, ativo: true, senhaTrocadaEm: true, emailVittamed: true, importadoDe: true, criadoEm: true, _count: { select: { conversas: true } } },
  });
  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Equipe" descricao="Quem entra no VittaHub Terapias e Consultas, com que papel e em que setor. Quem vem do VittaMed entra com o CPF e a senha de lá; quem você cria aqui recebe uma senha provisória, que aparece uma vez." />
      <Equipe euId={s.id} pontePronta={pontePronta()} equipe={equipe.map((u) => ({ ...u, criadoEm: u.criadoEm.toISOString(), senhaTrocada: !!u.senhaTrocadaEm, conversas: u._count.conversas }))} />
    </main>
  );
}
