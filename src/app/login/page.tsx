import Marca from "@/components/marca";
import Image from "next/image";
import { redirect } from "next/navigation";
import { sessaoAtual } from "@/lib/auth";
import { Icone } from "@/components/icones";
import FormularioLogin from "./formulario";

export const metadata = { title: "Entrar — VittaConsult" };

const DESTAQUES = [
  { icone: "whatsapp" as const, cor: "from-[#4cd964] to-[#28a745]", titulo: "O WhatsApp da clínica, pela API oficial", texto: "Os leads caem aqui e a equipe responde no jeito do WhatsApp: texto, áudio, foto, vídeo e PDF." },
  { icone: "equipe" as const, cor: "from-[#46e0e6] to-[#0a9ea8]", titulo: "Fila de leads e carteira de cada uma", texto: "Quem responde assume. Conversa com dona é só dela, da supervisora e da direção." },
  { icone: "brilho" as const, cor: "from-[#ffb340] to-[#ff8a00]", titulo: "Feito pra vender consultas e terapias", texto: "Próximo passo, respostas prontas e o histórico da família sempre à mão." },
];

export default async function PaginaLogin() {
  if (await sessaoAtual()) redirect("/painel/conversas");
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[linear-gradient(155deg,#0e4f66_0%,#0a3446_55%,#061f2b_100%)] p-12 lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(closest-side,rgb(0_184_192/0.35),transparent)]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(closest-side,rgb(76_217_100/0.18),transparent)]" />
        <div className="relative flex items-end gap-6 self-start">
          <Image src="/marca/logo-vertical-branco.png" alt="Vittalis Saúde" width={720} height={218} priority className="w-[11rem]" />
          <span className="mb-1 h-10 w-px bg-white/20" aria-hidden />
          <Marca clara tamanho="lg" />
        </div>
        <div className="relative max-w-md">
          <Image src="/app/icone-512.png" alt="" width={512} height={512} className="h-[76px] w-[76px] drop-shadow-[0_16px_28px_rgb(0_0_0/0.35)]" />
          <h2 className="mt-7 text-[38px] font-bold leading-[1.08] tracking-[-0.035em] text-white">
            O atendimento de consultas
            <br />e terapias, num lugar só.
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-white/65">
            O VittaConsult é o CRM de WhatsApp da equipe: cada lead chega, alguém assume, e a conversa segue até o agendamento.
          </p>
          <ul className="mt-9 space-y-5">
            {DESTAQUES.map((d) => (
              <li key={d.titulo} className="flex gap-3.5">
                <span className={`mt-0.5 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b ${d.cor} text-white shadow-[0_8px_18px_-8px_rgb(0_0_0/0.5)]`}>
                  <Icone nome={d.icone} className="h-[20px] w-[20px]" />
                </span>
                <div>
                  <p className="text-[15px] font-semibold text-white">{d.titulo}</p>
                  <p className="mt-0.5 text-[14px] leading-snug text-white/55">{d.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/35">Vittalis Saúde · São Luís-MA</p>
      </section>

      <section className="relative flex items-center justify-center overflow-hidden bg-fundo px-5 py-10">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-[-220px] h-[460px] w-[720px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(0_184_192/0.22),transparent)] lg:hidden" />
        <div className="relative w-full max-w-[23rem]">
          <div className="mb-8 text-center lg:hidden">
            <Image src="/app/icone-512.png" alt="Ícone do VittaConsult" width={512} height={512} priority className="mx-auto h-[84px] w-[84px] drop-shadow-[0_14px_24px_rgb(10_110_140/0.35)]" />
            <p className="mt-5 text-[34px] font-bold tracking-[-0.03em] text-carvao-900">VittaConsult</p>
            <p className="mt-0.5 text-[15px] text-carvao-500">Vittalis Saúde · Consultas e Terapias</p>
          </div>
          <div className="mb-6 hidden lg:block">
            <h1 className="text-[30px] font-bold tracking-[-0.025em] text-carvao-900">Entrar</h1>
            <p className="mt-1 text-[15px] text-carvao-500">O CPF e a senha do VittaMed, ou o seu e-mail da Vittalis.</p>
          </div>
          <h1 className="sr-only lg:hidden">Entrar no VittaConsult</h1>
          <div className="cartao p-6">
            <FormularioLogin />
          </div>
        </div>
      </section>
    </main>
  );
}
