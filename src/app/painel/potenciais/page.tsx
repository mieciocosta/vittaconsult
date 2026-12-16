import { exigirSessao } from "@/lib/auth";
import { auditar } from "@/lib/auditoria";
import { TituloSecao } from "@/components/ui";
import { listarPotenciais } from "@/lib/potenciais";
import Potenciais from "./potenciais";

export const metadata = { title: "Clientes em Potencial" };
export const dynamic = "force-dynamic";

/**
 * 🎯 Quem procurou consulta ou terapia e ainda nao fechou: a lista pra voltar
 * a chamar, com os numeros que filtram, do mais novo ao mais antigo. Regra
 * fixa em lib/potenciais.ts; a mesma regua de quem ve do chat.
 */
export default async function PaginaPotenciais() {
  const s = await exigirSessao();
  auditar(s.id, "abriu_potenciais").catch(() => {});
  const dados = await listarPotenciais(s, { comTirados: true });
  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Clientes em Potencial" descricao="Quem procurou consulta ou terapia e ainda não fechou. Do mais novo ao mais antigo; quem ninguém respondeu vem primeiro." />
      <Potenciais inicial={dados} euId={s.id} />
    </main>
  );
}
