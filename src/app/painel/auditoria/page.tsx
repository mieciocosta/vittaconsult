import { notFound } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { TituloSecao } from "@/components/ui";
import { panoramaDoDia } from "@/lib/auditoria-rica";
import { hojeISO } from "@/lib/datas";
import Auditoria from "./auditoria";

export const metadata = { title: "Auditoria" };
export const dynamic = "force-dynamic";

/** 🔎 Só a direção: quem fez o quê, quando, em que conversa, o que viu, de onde e em que aparelho. */
export default async function PaginaAuditoria() {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) notFound();
  const dia = hojeISO();
  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Auditoria" descricao="Quem fez o quê, a hora, em que conversa, o que abriu (a própria mídia), de que internet e em que aparelho. Só a direção vê, e a leitura também fica registrada." />
      <Auditoria diaInicial={dia} panoramaInicial={await panoramaDoDia(dia)} />
    </main>
  );
}
