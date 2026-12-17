import Image from "next/image";
import { redirect } from "next/navigation";
import { sessaoAtual } from "@/lib/auth";
import FormularioLogin from "./formulario";
import Saudacao from "./saudacao";
import { BotaoInstalarApp } from "@/components/instalar-app";

export const metadata = { title: "Entrar — VittaHub Terapias e Consultas" };

/* A entrada nas cores e no desenho do início do VittaMed (16/12, o dono: "deixa o design
   parecido com o design de cores, com o início do VittaMed"): à esquerda a identidade em
   petróleo profundo com fio dourado, diamante em traço fino e os serviços em cartões de vidro;
   à direita o acesso num cartão branco elevado. */
const GRUPOS = [
  { titulo: "Terapias", cor: "#c4a4f0", icone: "terapia", itens: ["Psicologia ABA", "Fonoaudiologia", "Terapia Ocupacional", "Psicologia clínica", "NeuroPsicologia", "Psicomotricidade"] },
  { titulo: "Consultas", cor: "#6fd3ea", icone: "consulta", itens: ["Pediatria", "NeuroPediatria", "Psiquiatria", "Dermatologia", "Nutrição"] },
];

/* O detalhe que é só do VittaConsult (16/12, o dono: "coloca alguns detalhes premium para
   diferenciar"): no lugar do 3º cartão, uma conversa de WhatsApp acontecendo ao vivo, em vidro.
   Texto de EXEMPLO, sem cliente de verdade; com "reduzir movimento", fica parada e inteira. */
function ConversaAoVivo() {
  return (
    <div className="vc-vm-cartao vc-ao-vivo rounded-2xl" aria-hidden>
      <div className="flex items-center gap-2.5">
        <span className="vc-vm-ico grid place-items-center rounded-xl" style={{ background: "#8fe0b81f", border: "1px solid #8fe0b855" }}><IconeGrupo nome="conversa" cor="#8fe0b8" /></span>
        <div className="min-w-0">
          <p className="vc-vm-cartao-tit font-bold uppercase tracking-[0.14em] text-white">Atendimento</p>
          <p className="flex items-center gap-1.5 text-[11px] text-white/60"><span className="vc-pulso" />WhatsApp oficial · ao vivo</p>
        </div>
      </div>
      <div className="vc-mini-chat mt-3.5">
        <p className="vc-mini b1 cliente">Oi! Tem horário pra fono essa semana? 🙏</p>
        <p className="vc-mini b2 clinica">Tem sim! Quinta às 14h com a Dra. Ana 💙<span className="vc-mini-hora">14:02 <b>✓✓</b></span></p>
        <p className="vc-mini b3 cliente">Perfeito, pode marcar!</p>
        <p className="vc-mini b4 clinica vc-digitando"><i /><i /><i /></p>
      </div>
    </div>
  );
}

function IconeGrupo({ nome, cor }: { nome: string; cor: string }) {
  const p = { fill: "none", stroke: cor, strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" aria-hidden>
      {nome === "consulta" && <g {...p}><path d="M5 3v5a5 5 0 0010 0V3M5 3H4M15 3h1M10 13v3a5 5 0 0010 0v-2" /><circle cx="20" cy="12" r="2" /></g>}
      {nome === "terapia" && <g {...p}><path d="M9 3h4a2 2 0 104 0h2v5a2 2 0 110 4v5h-5a2 2 0 10-4 0H5v-5a2 2 0 100-4V3z" /></g>}
      {nome === "conversa" && <g {...p}><path d="M4 5.5h16v10H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></g>}
    </svg>
  );
}

export default async function PaginaLogin() {
  if (await sessaoAtual()) redirect("/painel/conversas");
  return (
    <main className="flex min-h-dvh flex-col bg-[#f6f8fa] lg:flex-row">
      {/* ═══ ESQUERDA · IDENTIDADE (petróleo do VittaMed) ═══ */}
      <section className="vc-vm-arte relative overflow-hidden text-white lg:min-h-dvh lg:w-[55%]">
        <div aria-hidden className="pointer-events-none absolute -left-32 -top-48 h-[620px] w-[620px] rounded-full blur-[140px]" style={{ background: "rgba(0,169,206,.22)" }} />
        <div aria-hidden className="pointer-events-none absolute -bottom-56 right-0 h-[520px] w-[520px] rounded-full blur-[150px]" style={{ background: "rgba(201,162,39,.10)" }} />
        <svg viewBox="0 0 400 340" aria-hidden className="pointer-events-none absolute -right-24 top-1/2 hidden w-[620px] max-w-none -translate-y-1/2 lg:block" style={{ opacity: 0.09 }}>
          <g fill="none" stroke="#e9cf9a" strokeWidth="1.1" strokeLinejoin="round">
            <path d="M80 20h240l70 90-190 220L10 110z" />
            <path d="M10 110h380M80 20l50 90 70-90 70 90 50-90M130 110l70 220 70-220" />
          </g>
        </svg>

        <div className="vc-vm-entrada relative z-10 flex h-full flex-col justify-between gap-5 px-7 py-7 sm:px-10 sm:py-10 lg:px-12 lg:py-12 xl:py-14">
          <div className="flex items-center justify-between gap-4">
            <Image src="/marca/logo-vertical-branco.png" alt="Vittalis Saúde" width={720} height={218} priority className="h-11 w-auto object-contain lg:h-14 xl:h-16" />
            <span className="hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] sm:inline-flex" style={{ background: "rgba(201,162,39,.10)", border: "1px solid rgba(233,207,154,.38)", color: "#efd9a8" }}>
              <span style={{ letterSpacing: 0 }}>✦</span> VittaHub Terapias e Consultas
            </span>
          </div>

          <div className="max-w-[640px] xl:max-w-[860px]">
            <p className="text-[11px] font-bold uppercase tracking-[0.3em]" style={{ color: "rgba(233,207,154,.8)" }}>Área da equipe de atendimento</p>
            <h2 className="vc-vm-titulo mt-2 text-[28px] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-[42px]">
              CRM de Consultas{" "}
              <span className="vc-ouro-brilho">e Terapias</span>
            </h2>
            <div className="mt-5 hidden h-px w-20 lg:block" style={{ background: "linear-gradient(90deg, #e9cf9a, rgba(233,207,154,0))" }} />
            <p className="mt-4 hidden max-w-md text-[15px] font-light lg:block leading-relaxed text-white/75 lg:text-[17px] xl:text-[19px]">Cada conversa é o começo do cuidado de uma família.</p>

            {/* no celular os cartões somem; a conversa ao vivo fica (é o que diferencia o VittaConsult) */}
            <div className="vc-ao-vivo-cel mt-5 max-w-[420px] lg:hidden"><ConversaAoVivo /></div>
            <div className="vc-vm-servicos mt-10 hidden gap-3 lg:grid lg:grid-cols-3 xl:gap-4">
              {GRUPOS.map((g) => (
                <div key={g.titulo} className="vc-vm-cartao rounded-2xl" style={{ background: "linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.03))", border: "1px solid rgba(255,255,255,.10)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.08)" }}>
                  <span className="vc-vm-ico grid place-items-center rounded-xl" style={{ background: `${g.cor}1f`, border: `1px solid ${g.cor}55` }}><IconeGrupo nome={g.icone} cor={g.cor} /></span>
                  <p className="vc-vm-cartao-tit mt-3 font-bold uppercase tracking-[0.14em] text-white">{g.titulo}</p>
                  <ul className="vc-vm-lista mt-2.5">
                    {g.itens.map((i) => (
                      <li key={i} className="flex gap-1.5 leading-snug text-white/75"><span aria-hidden style={{ color: g.cor }}>·</span><span>{i}</span></li>
                    ))}
                  </ul>
                </div>
              ))}
              <ConversaAoVivo />
            </div>
          </div>

          <div className="hidden items-end justify-between gap-4 border-t pt-5 lg:flex" style={{ borderColor: "rgba(255,255,255,.12)" }}>
            <span className="text-[17px] italic text-white/90" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>“Sua vida é preciosa”</span>
            <span className="text-[12px] tracking-wide text-white/45">Jardim Renascença · São Luís, MA</span>
          </div>
        </div>
      </section>

      {/* ═══ DIREITA · ACESSO (cartão branco elevado) ═══ */}
      <section className="vc-vm-acesso relative flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="vc-surge w-full max-w-[440px]">
          <div className="vc-vm-cartao-acesso relative rounded-[28px] px-7 py-8 sm:px-10 sm:py-10">
            <span aria-hidden className="vc-monograma">VH</span>
            <div className="flex items-center justify-between">
              <Image src="/marca/logo-vertical-colorida.png" alt="Vittalis Saúde" width={720} height={218} priority className="logo-claro h-9 w-auto object-contain" />
              <Image src="/marca/logo-vertical-branco.png" alt="" width={720} height={218} className="logo-escuro h-9 w-auto object-contain" />
              <span className="vc-vm-seguro inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em]">
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
                Acesso seguro
              </span>
            </div>
            <div className="mt-6 h-px" style={{ background: "linear-gradient(90deg, rgba(201,162,39,.55), rgba(201,162,39,0))" }} />
            <Saudacao />
            <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-carvao-900 sm:text-[30px]">Boas-vindas ao VittaHub Terapias e Consultas</h1>
            <p className="mb-7 mt-2 text-[14.5px] text-carvao-500">Entre com o seu CPF e a sua senha do VittaMed para abrir as suas conversas.</p>
            <FormularioLogin />
            <BotaoInstalarApp />
            <p className="mt-6 text-center text-[13px] text-carvao-500">Esqueceu a senha? <span className="font-semibold text-vitta-700">Fale com a Direção.</span></p>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-carvao-500">
            <span className="vc-selo-meta"><span className="vc-pulso verde" />WhatsApp oficial da Meta</span>
            <span aria-hidden className="text-carvao-300">•</span>
            <span>🔒 Conexão protegida</span>
            <span aria-hidden className="text-carvao-300">•</span>
            <span>🛡️ Dados protegidos (LGPD)</span>
            <span aria-hidden className="text-carvao-300">•</span>
            <span>Acesso restrito à equipe</span>
          </div>
        </div>
      </section>
    </main>
  );
}
