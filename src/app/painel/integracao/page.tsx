import { notFound } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { TituloSecao } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import * as vm from "@/lib/vittamed";
import { lerUltima, ORIGEM_DEMO } from "@/lib/sincronizar";
import { demoLigado } from "@/lib/demo";
import { hora, rotuloDia } from "@/lib/datas";
import BotaoSincronizar from "./botao";
import BotaoEquipe from "./botao-equipe";

export const metadata = { title: "Integração com o VittaMed" };
export const dynamic = "force-dynamic";

/**
 * A tela da direcao sobre a ponte com o VittaMed: se esta configurada, se
 * responde, quando foi a ultima sincronizacao e o que trouxe. Nunca mostra o token.
 */
export default async function PaginaIntegracao() {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) notFound();
  const pronta = vm.pontePronta();
  const falta = vm.faltaConfigurar();
  const [status, ultima, pacientes, demo, profissionais, atendimentos, planos] = await Promise.all([
    pronta ? vm.statusPonte() : null,
    lerUltima(),
    prisma.paciente.count({ where: { ativo: true } }),
    prisma.paciente.count({ where: { origem: ORIGEM_DEMO } }),
    prisma.profissional.count({ where: { ativo: true } }),
    prisma.atendimento.count(),
    prisma.plano.count({ where: { status: "ativo" } }),
  ]);
  const ultimaFicha = (await prisma.configuracao.findUnique({ where: { chave: "ponte_ficha_ultima" } }).catch(() => null))?.valor as { quando: string; ok: boolean; motivo: string | null } | undefined;
  const ultimoLogin = (await prisma.configuracao.findUnique({ where: { chave: "ponte_login_ultima" } }).catch(() => null))?.valor as { quando: string; ok: boolean; motivo: string | null; digitos: number } | undefined;
  const responde = status?.ok === true;
  const erroPonte = status && !status.ok && "erro" in status ? status.erro : null;

  return (
    <main className="mx-auto w-full max-w-[900px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="Integração com o VittaMed" descricao="O paciente, a agenda, as sessões e os planos nascem no VittaMed. O VittaHub Terapias e Consultas só lê, de 10 em 10 minutos, pra mostrar ao lado de cada conversa." />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`cartao border-l-4 p-5 ${responde ? "border-emerald-500" : pronta ? "border-rose-500" : demoLigado() ? "border-roxo" : "border-amber-500"}`}>
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Ponte</p>
          <p className="mt-1 text-[22px] font-bold text-carvao-900">{responde ? "Ligada e respondendo" : pronta ? "Configurada, sem resposta" : demoLigado() ? "Modo de teste" : "Não configurada"}</p>
          <p className="mt-1 text-[14px] text-carvao-500">
            {responde && status && "dados" in status
              ? `O VittaMed respondeu agora: ${status.dados.pacientes} pacientes, ${status.dados.profissionais} profissionais, ${status.dados.planos_ativos} planos ativos lá.`
              : erroPonte ?? (demoLigado() ? "A carteira é fictícia (pacientes Exemplo) só pra ver as telas. Pra ligar de verdade, preencha as variáveis abaixo." : "Nada é lido até as variáveis estarem no Railway.")}
          </p>
        </div>
        <div className="cartao p-5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Última sincronização</p>
          {ultima ? (
            <>
              <p className="mt-1 text-[22px] font-bold text-carvao-900">
                {ultima.ok ? "✅" : "❌"} {rotuloDia(ultima.quando)} às {hora(ultima.quando)}
              </p>
              <p className="mt-1 text-[14px] text-carvao-500">{ultima.ok ? `${ultima.profissionais} profissionais · ${ultima.pacientes} pacientes lidos · ${ultima.atendimentos} atendimentos · ${ultima.planos} planos · ${ultima.casados} pacientes com conversa aqui · ${(ultima.duracaoMs / 1000).toFixed(1)} s` : ultima.erro}</p>
            </>
          ) : (
            <p className="mt-1 text-[14px] text-carvao-500">Ainda não rodou nenhuma.</p>
          )}
        </div>
        <div className="cartao p-5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">O que está aqui</p>
          <p className="mt-1 text-[22px] font-bold text-carvao-900">{pacientes} pacientes</p>
          <p className="mt-1 text-[14px] text-carvao-500">
            {profissionais} profissionais · {atendimentos} atendimentos · {planos} planos ativos{demo ? ` · ${demo} fictícios do modo de teste` : ""}
          </p>
        </div>
        <div className="cartao flex flex-col justify-between p-5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Agora</p>
          <BotaoSincronizar pronta={pronta} />
        </div>
      </div>

      <section className="cartao mt-5 p-5">
        <h2 className="text-[17px] font-semibold text-carvao-900">🔐 Ficha no VittaMed já logada</h2>
        <p className="mt-1 text-[14px] text-carvao-600">Quem toca em Ficha entra no VittaMed sem passar pelo login, desde que tenha conta ativa lá com o MESMO e-mail daqui. O VittaMed precisa estar com a entrada pela ponte publicada.</p>
        <p className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${ultimaFicha ? (ultimaFicha.ok ? "bg-emerald-500/10 text-emerald-800" : "bg-rose-500/10 text-rose-700") : "bg-preenche text-carvao-500"}`} data-testid="ficha-ultima">
          {ultimaFicha ? `Última tentativa ${rotuloDia(ultimaFicha.quando)} às ${hora(ultimaFicha.quando)}: ${ultimaFicha.ok ? "entrou logado ✅" : `não deu · ${ultimaFicha.motivo ?? "sem detalhe"}`}` : "Ninguém abriu uma ficha ainda."}
        </p>
      </section>

      <section className="cartao mt-5 p-5">
        <h2 className="text-[17px] font-semibold text-carvao-900">👥 A equipe do VittaMed aqui</h2>
        <p className="mt-1 text-[14px] text-carvao-600">Quem não é profissional de saúde (recepção, coordenação, financeiro, administração) ganha acesso aqui sozinho, a cada sincronização, já ligado ao CPF: entra com a senha do VittaMed. Quem é desligado lá é desligado aqui. Papel e setores você ajusta em Equipe.</p>
        {ultima?.equipe ? <p className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${ultima.equipe.ok ? "bg-emerald-500/10 text-emerald-800" : "bg-rose-500/10 text-rose-700"}`} data-testid="equipe-ultima">{ultima.equipe.ok ? `Na última sincronização: ${ultima.equipe.total} pessoas do VittaMed · ${ultima.equipe.criados} acessos novos · ${ultima.equipe.ligados} ligados · ${ultima.equipe.desligados} desligados` : `A equipe não veio: ${ultima.equipe.erro}`}</p> : null}
        <div className="mt-3 max-w-sm"><BotaoEquipe pronta={pronta} /></div>
      </section>

      <section className="cartao mt-5 p-5">
        <h2 className="text-[17px] font-semibold text-carvao-900">🔑 Entrar com o CPF e a senha do VittaMed</h2>
        <p className="mt-1 text-[14px] text-carvao-600">Na tela de entrada, o CPF (do jeito que a pessoa entra no VittaMed) e a senha de lá. O VittaMed confere e responde; a senha nunca é guardada aqui. Quem ainda não tem acesso aqui não entra: crie em Equipe.</p>
        <p className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${ultimoLogin ? (ultimoLogin.ok ? "bg-emerald-500/10 text-emerald-800" : "bg-rose-500/10 text-rose-700") : "bg-preenche text-carvao-500"}`} data-testid="login-ultimo">
          {ultimoLogin ? `Última entrada pelo CPF ${rotuloDia(ultimoLogin.quando)} às ${hora(ultimoLogin.quando)} (${ultimoLogin.digitos} dígitos): ${ultimoLogin.ok ? "entrou ✅" : `não deu · ${ultimoLogin.motivo ?? "sem detalhe"}`}` : "Ninguém tentou entrar pelo CPF ainda."}
        </p>
      </section>

      <section className="cartao mt-5 p-5">
        <h2 className="text-[17px] font-semibold text-carvao-900">Como ligar a ponte</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-carvao-700">
          <li>
            Invente uma chave de integração (uma frase longa, 16+ caracteres) e grave-a nas <b>Variables</b> dos DOIS projetos do Railway com o mesmo nome: <code className="rounded bg-preenche px-1">INTEGRACAO_TOKEN</code>. No VittaMed ela já é a mesma que serve o VittaHub e o VittaGestão.
          </li>
          <li>
            Neste sistema (VittaHub Terapias e Consultas), grave também <code className="rounded bg-preenche px-1">VITTAMED_API_URL</code> com o endereço do VittaMed (ex.: <code className="rounded bg-preenche px-1">https://vittamed.vittalissaude.com.br</code>).
          </li>
          <li>Publique o VittaMed com as rotas <code className="rounded bg-preenche px-1">/api/integracao/*</code> (pull request aberto no repositório dele).</li>
          <li>Volte aqui e toque em <b>Sincronizar agora</b>. Depois disso, roda sozinho de 10 em 10 minutos.</li>
          <li>Só leitura: o VittaHub Terapias e Consultas nunca escreve no VittaMed. Evolução, diagnóstico e receita não vêm pra cá.</li>
        </ol>
        {falta.length ? (
          <p className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">
            Falta configurar: <b>{falta.join(" · ")}</b>
          </p>
        ) : (
          <p className="mt-4 rounded-xl bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-800">As duas variáveis estão preenchidas.</p>
        )}
      </section>
    </main>
  );
}
