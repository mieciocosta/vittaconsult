import { exigirSessao } from "@/lib/auth";
import { TituloSecao } from "@/components/ui";
import Respostas from "./respostas";

export const metadata = { title: "Respostas prontas" };

export default async function PaginaRespostas() {
  await exigirSessao();
  return (
    <main className="mx-auto w-full max-w-[900px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Respostas prontas" descricao="Na conversa, digite / e o atalho (ex.: /endereco). O texto vai pra caixa de escrever: nada sai sozinho." />
      <Respostas />
    </main>
  );
}
