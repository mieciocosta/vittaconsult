import Link from "next/link";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";

export const metadata = { title: "Ficha no VittaMed" };
export const dynamic = "force-dynamic";

/** A entrada logada no VittaMed não deu: o motivo, com todas as letras, e o caminho comum. */
export default async function PaginaFicha({ searchParams }: { searchParams: Promise<{ m?: string; l?: string }> }) {
  const s = await exigirSessao();
  const { m, l } = await searchParams;
  const link = l && /^https?:\/\//.test(l) ? l : null;
  const semConta = /conta ativa|e-mail|cpf|login/i.test(m ?? "");
  const token = /401|token/i.test(m ?? "");
  return (
    <main className="mx-auto w-full max-w-[640px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-8 lg:px-7">
      <div className="cartao p-6" data-testid="ficha-erro">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-amber-600">Ficha no VittaMed</p>
        <h1 className="mt-1 text-[24px] font-bold tracking-[-0.02em] text-carvao-900">Não consegui entrar já logado no VittaMed</h1>
        <p className="mt-2 text-[14px] text-carvao-700">
          {semConta
            ? <>O VittaMed não achou a sua conta pelo login usado. Lá se entra pelo <b>CPF</b>: a direção escreve o seu CPF em <b>Equipe → 🩺 Login no VittaMed</b> (aqui no VittaHub Terapias e Consultas) e a ficha passa a abrir logada. Também vale pôr o e-mail <b>{s.email}</b> na sua conta de lá (Usuários, no VittaMed).</>
            : token
              ? <>O VittaMed recusou a chave da ponte. A variável <code className="rounded bg-preenche px-1">INTEGRACAO_TOKEN</code> precisa ser a MESMA nos dois projetos do Railway.</>
              : <>O VittaMed respondeu: <b>{m || "sem detalhe"}</b>.</>}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {link ? <a href={link} className="botao-primario">Abrir a ficha com o login do VittaMed ↗</a> : null}
          <Link href="/painel/pacientes" className="botao-secundario">Voltar aos Pacientes</Link>
          {podeAdministrar(s.papel) ? <Link href="/painel/integracao" className="botao-secundario">Integração VittaMed</Link> : null}
        </div>
      </div>
    </main>
  );
}
