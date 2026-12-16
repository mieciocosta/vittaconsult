import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sessaoAtual } from "@/lib/auth";
import FormularioSenha from "./formulario";

export const metadata = { title: "Sua senha" };

/** Fica FORA do /painel de proposito: o painel manda pra ca quem ainda esta com a senha provisoria. */
export default async function TrocarSenha() {
  const s = await sessaoAtual();
  if (!s) redirect("/login");
  const obrigatoria = !s!.senhaTrocada;
  const primeiro = s!.nome.replace(/^(enf\.|dra?\.)\s*/i, "").split(" ")[0];
  return (
    <main className="flex min-h-dvh items-center justify-center bg-fundo px-4 py-10">
      <div className="w-full max-w-[24rem]">
        <Image src="/marca/logo-vertical-colorida.png" alt="Vittalis Saúde" width={720} height={219} priority className="logo-claro mx-auto mb-8 w-[11rem]" />
        <Image src="/marca/logo-vertical-branco.png" alt="Vittalis Saúde" width={720} height={218} priority className="logo-escuro mx-auto mb-8 w-[11rem]" />
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[16px] bg-gradient-to-b from-[#7d7bff] to-[#5856d6] text-[26px] text-white shadow-suave">🔐</span>
        <h1 className="text-center text-[28px] font-bold tracking-[-0.025em] text-carvao-900">{obrigatoria ? `${primeiro}, crie a sua senha` : "Trocar minha senha"}</h1>
        <p className="mx-auto mt-2 max-w-[21rem] text-center text-[15px] leading-relaxed text-carvao-500">
          {obrigatoria
            ? "Você entrou com uma senha provisória, que outras pessoas conhecem. Crie uma só sua pra proteger as conversas dos clientes."
            : "Use pelo menos 8 caracteres. Uma frase curta é mais fácil de lembrar e mais difícil de adivinhar."}
        </p>
        <div className="cartao mt-7 p-6">
          <FormularioSenha />
        </div>
        {!obrigatoria ? (
          <p className="mt-5 text-center text-[15px]">
            <Link href="/painel/conversas" className="font-semibold text-vitta-600">Voltar</Link>
          </p>
        ) : null}
      </div>
    </main>
  );
}
