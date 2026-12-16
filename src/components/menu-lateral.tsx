"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icone, type NomeIcone } from "./icones";
import { sair } from "@/app/actions/sessao";
import TemaBotao from "./tema-botao";

type Item = { href: string; rotulo: string; icone: NomeIcone; cor: string };

/* Cada tela com o seu quadradinho colorido, como nos Ajustes do iPhone. */
const CONVERSAS: Item = { href: "/painel/conversas", rotulo: "Conversas", icone: "conversa", cor: "from-[#4cd964] to-[#28a745]" };
const EQUIPE: Item = { href: "/painel/equipe", rotulo: "Equipe", icone: "equipe", cor: "from-[#46e0e6] to-[#0a9ea8]" };
const RESPOSTAS: Item = { href: "/painel/respostas", rotulo: "Respostas prontas", icone: "nota", cor: "from-[#ffb340] to-[#ff8a00]" };
const POTENCIAIS: Item = { href: "/painel/potenciais", rotulo: "Clientes em Potencial", icone: "grafico", cor: "from-[#ffb340] to-[#ff6a00]" };
const PACIENTES: Item = { href: "/painel/pacientes", rotulo: "Pacientes", icone: "familia", cor: "from-[#ff7a9e] to-[#e0366c]" };
const CONEXAO: Item = { href: "/painel/conexao", rotulo: "WhatsApp", icone: "whatsapp", cor: "from-[#7d7bff] to-[#5856d6]" };
const ANUNCIOS: Item = { href: "/painel/anuncios", rotulo: "Anúncios vs Leads", icone: "grafico", cor: "from-[#ff5e7e] to-[#c2185b]" };
const AUDITORIA: Item = { href: "/painel/auditoria", rotulo: "Auditoria", icone: "alerta", cor: "from-[#636366] to-[#2c2c2e]" };
const INTEGRACAO: Item = { href: "/painel/integracao", rotulo: "Integração VittaMed", icone: "plano", cor: "from-[#8e8e93] to-[#636366]" };

function Quadrado({ item }: { item: Item }) {
  return (
    <span className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-gradient-to-b ${item.cor} text-white`}>
      <Icone nome={item.icone} className="h-[17px] w-[17px]" />
    </span>
  );
}

export default function MenuLateral({
  nome,
  papel,
  administra,
  gestao,
  tema,
  naoLidas,
}: {
  nome: string;
  papel: string;
  administra: boolean;
  gestao: boolean;
  tema: "auto" | "light" | "dark";
  naoLidas: number;
}) {
  const caminho = usePathname();
  const params = useSearchParams();
  const [maisEm, setMaisEm] = useState<string | null>(null);
  const mais = maisEm === caminho;
  // conversa aberta no celular: a capsula sai pra deixar a caixa de escrever livre
  const conversaAberta = caminho.startsWith("/painel/conversas") && !!params.get("c");
  const [pendentes, setPendentes] = useState(naoLidas);
  useEffect(() => {
    const ao = (e: Event) => setPendentes((e as CustomEvent<number>).detail);
    window.addEventListener("vc-nao-lidas", ao);
    return () => window.removeEventListener("vc-nao-lidas", ao);
  }, []);

  const ativo = (href: string) => caminho.startsWith(href);
  const linha = (item: Item) => {
    const sel = ativo(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={sel ? "page" : undefined}
        onClick={() => setMaisEm(null)}
        className={`flex items-center gap-3 rounded-xl px-2.5 py-[7px] text-[15px] font-medium transition duration-200 ease-mola active:scale-[0.98] ${sel ? "bg-botao text-white" : "text-carvao-800 hover:bg-preenche"}`}
      >
        <Quadrado item={item} />
        <span className="flex-1">{item.rotulo}</span>
        {item === CONVERSAS && pendentes > 0 ? (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${sel ? "bg-white/25 text-white" : "bg-rose-500 text-white"}`}>{pendentes}</span>
        ) : null}
      </Link>
    );
  };
  const titulo = (t: string) => <p className="mb-1 mt-5 px-2.5 text-[13px] font-semibold text-carvao-400">{t}</p>;

  const lista = (
    <nav className="flex flex-col gap-0.5">
      {titulo("Atendimento")}
      {linha(CONVERSAS)}
      {linha(POTENCIAIS)}
      {linha(PACIENTES)}
      {linha(RESPOSTAS)}
      {gestao ? (
        <>
          {titulo("Gestão")}
          {linha(ANUNCIOS)}
        </>
      ) : null}
      {administra ? (
        <>
          {titulo("Direção")}
          {linha(EQUIPE)}
          {linha(CONEXAO)}
          {linha(INTEGRACAO)}
          {linha(AUDITORIA)}
        </>
      ) : null}
    </nav>
  );

  const abas: Item[] = [CONVERSAS, POTENCIAIS, PACIENTES];
  const idx = abas.findIndex((a) => ativo(a.href));
  const colunas = abas.length + 1;
  const indice = mais || idx === -1 ? abas.length : idx;

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[16.5rem] shrink-0 flex-col border-r border-separador bg-fundo px-3 pb-4 pt-5 lg:flex">
        <Link href="/painel/conversas" className="mb-4 block px-2.5">
          <Image src="/marca/logo-vertical-colorida.png" alt="Vittalis Saúde" width={720} height={218} priority className="logo-claro h-auto w-[9.5rem]" />
          <Image src="/marca/logo-vertical-branco.png" alt="Vittalis Saúde" width={720} height={218} priority className="logo-escuro h-auto w-[9.5rem]" />
          <span className="mt-2 block text-[13px] font-semibold tracking-[0.01em] text-vitta-600">VittaConsult · Consultas e Terapias</span>
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto pb-4">{lista}</div>
        <div className="mb-2 flex justify-end">
          <TemaBotao inicial={tema} />
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-superficie px-3 py-2.5 shadow-suave">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-carvao-900">{nome}</p>
            <p className="text-xs text-carvao-500">{papel}</p>
          </div>
          <Link href="/trocar-senha" className="rounded-lg p-2 text-carvao-500 transition hover:bg-preenche hover:text-vitta-600" title="Trocar senha" aria-label="Trocar senha">
            <Icone nome="chave" className="h-[18px] w-[18px]" />
          </Link>
          <form action={sair}>
            <button className="rounded-lg p-2 text-carvao-500 transition hover:bg-preenche hover:text-rose-600" title="Sair" aria-label="Sair">
              <Icone nome="sair" className="h-[18px] w-[18px]" />
            </button>
          </form>
        </div>
      </aside>

      {/* celular: capsula de vidro */}
      <nav
        aria-label="Telas"
        className={`vidro fixed bottom-[calc(14px+env(safe-area-inset-bottom,0px))] left-[max(16px,env(safe-area-inset-left,0px))] right-[max(16px,env(safe-area-inset-right,0px))] z-40 grid h-16 rounded-[32px] p-1 shadow-[0_12px_34px_-10px_rgb(0_0_0/0.28),inset_0_0_0_0.5px_rgb(255_255_255/0.45)] transition duration-300 ease-mola lg:hidden ${conversaAberta ? "pointer-events-none translate-y-24 opacity-0" : ""}`}
        style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}
      >
        <i
          aria-hidden
          className="absolute bottom-1 left-1 top-1 rounded-[28px] bg-vitta-500/15 transition-transform duration-500 ease-mola"
          style={{ width: `calc((100% - 8px) / ${colunas})`, transform: `translateX(${indice * 100}%)` }}
        />
        {abas.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            onClick={() => setMaisEm(null)}
            aria-current={ativo(a.href) && !mais ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition active:scale-90 ${ativo(a.href) && !mais ? "text-vitta-600" : "text-carvao-500"}`}
          >
            <span className="relative">
              <Icone nome={a.icone} className="h-6 w-6" />
              {a === CONVERSAS && pendentes > 0 ? <span className="absolute -right-2 -top-1.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{pendentes}</span> : null}
            </span>
            {a.rotulo.split(" ")[0]}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMaisEm(mais ? null : caminho)}
          aria-expanded={mais}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition active:scale-90 ${indice === abas.length ? "text-vitta-600" : "text-carvao-500"}`}
        >
          <Icone nome="mais" className="h-6 w-6" />
          Mais
        </button>
      </nav>

      <div className={`fixed inset-0 z-30 lg:hidden ${mais ? "visible" : "pointer-events-none invisible delay-500"}`} aria-hidden={!mais}>
        <button type="button" tabIndex={mais ? 0 : -1} aria-label="Fechar menu" onClick={() => setMaisEm(null)} className={`absolute inset-0 bg-black/25 transition-opacity duration-300 ${mais ? "opacity-100" : "opacity-0"}`} />
        <div className={`absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-[28px] bg-fundo px-4 pb-[calc(104px+env(safe-area-inset-bottom,0px))] pt-3 shadow-elevado transition-transform duration-500 ease-mola ${mais ? "translate-y-0" : "translate-y-full"}`}>
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-carvao-300" />
          <div className="rounded-[22px] bg-superficie p-2 shadow-suave">{lista}</div>
          <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-superficie px-4 py-3 shadow-suave">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-carvao-900">{nome}</p>
              <p className="text-xs text-carvao-500">{papel}</p>
            </div>
            <TemaBotao inicial={tema} compacto />
            <Link href="/trocar-senha" aria-label="Trocar senha" className="flex h-10 w-10 items-center justify-center rounded-full bg-preenche text-carvao-600">
              <Icone nome="chave" className="h-5 w-5" />
            </Link>
            <form action={sair}>
              <button className="botao-secundario text-rose-600">Sair</button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
