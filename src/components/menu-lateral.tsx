"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icone, type NomeIcone } from "./icones";
import { sair } from "@/app/actions/sessao";
import TemaBotao from "./tema-botao";
import { Avatar } from "./ui";

type Item = { href: string; rotulo: string; icone: NomeIcone; cor: string };

/* ⇤ Menu que recolhe (16/12, o dono: "quero um botão de recolher e expandir o menu
   lateral"): recolhido fica só a coluna de ícones (76 px) com a dica no passar do
   mouse; a escolha fica no aparelho (vc_menu_recolhido) e vale em todas as telas. */
const CHAVE_RECOLHIDO = "vc_menu_recolhido";
const lerRecolhido = () => localStorage.getItem(CHAVE_RECOLHIDO) === "1";
function assinarRecolhido(cb: () => void) {
  window.addEventListener("vc-menu-recolhido", cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener("vc-menu-recolhido", cb); window.removeEventListener("storage", cb); };
}
function gravarRecolhido(v: boolean) {
  localStorage.setItem(CHAVE_RECOLHIDO, v ? "1" : "0");
  window.dispatchEvent(new Event("vc-menu-recolhido"));
}

/* Cada tela com o seu quadradinho colorido, como nos Ajustes do iPhone. */
const CONVERSAS: Item = { href: "/painel/conversas", rotulo: "Conversas", icone: "conversa", cor: "from-[#34d399] to-[#059669]" };
const EQUIPE: Item = { href: "/painel/equipe", rotulo: "Equipe", icone: "equipe", cor: "from-[#2dd4bf] to-[#0a9ea8]" };
const RESPOSTAS: Item = { href: "/painel/respostas", rotulo: "Respostas prontas", icone: "nota", cor: "from-[#38bdf8] to-[#0284c7]" };
const POTENCIAIS: Item = { href: "/painel/potenciais", rotulo: "Clientes em Potencial", icone: "grafico", cor: "from-[#fbbf24] to-[#f59e0b]" };
const PACIENTES: Item = { href: "/painel/pacientes", rotulo: "Pacientes", icone: "familia", cor: "from-[#fb7185] to-[#e11d48]" };
const CONEXAO: Item = { href: "/painel/conexao", rotulo: "WhatsApp", icone: "whatsapp", cor: "from-[#4ade80] to-[#16a34a]" };
const ANUNCIOS: Item = { href: "/painel/anuncios", rotulo: "Anúncios vs Leads", icone: "grafico", cor: "from-[#a78bfa] to-[#7c3aed]" };
const AUDITORIA: Item = { href: "/painel/auditoria", rotulo: "Auditoria", icone: "alerta", cor: "from-[#94a3b8] to-[#475569]" };
const INTEGRACAO: Item = { href: "/painel/integracao", rotulo: "Integração VittaMed", icone: "plano", cor: "from-[#818cf8] to-[#4f46e5]" };

function Quadrado({ item }: { item: Item }) {
  return (
    <span className={`vc-quadrado flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-b ${item.cor} text-white`}>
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
  leadsHoje,
}: {
  nome: string;
  papel: string;
  administra: boolean;
  gestao: boolean;
  tema: "auto" | "light" | "dark";
  naoLidas: number;
  leadsHoje: { total: number; consultas: number; terapias: number; semSetor: number };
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

  const recolhido = useSyncExternalStore(assinarRecolhido, lerRecolhido, () => false);
  const ativo = (href: string) => caminho.startsWith(href);
  const linha = (item: Item, mini = false) => {
    const sel = ativo(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={sel ? "page" : undefined}
        onClick={() => setMaisEm(null)}
        title={mini ? item.rotulo : undefined}
        aria-label={mini ? item.rotulo : undefined}
        className={`vc-menu-item relative flex items-center gap-3 rounded-[12px] py-[7px] text-[15px] font-medium transition duration-200 ease-mola active:scale-[0.98] ${mini ? "justify-center px-0" : "px-2.5"} ${sel ? "bg-botao text-white" : "text-carvao-800 hover:bg-preenche"}`}
      >
        <Quadrado item={item} />
        {mini ? null : <span className="min-w-0 flex-1 truncate">{item.rotulo}</span>}
        {item === CONVERSAS && pendentes > 0 ? (
          <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${mini ? "absolute -right-0.5 -top-0.5 px-1 text-[10px]" : ""} ${sel ? "bg-white/25 text-white" : "bg-rose-500 text-white"}`}>{pendentes}</span>
        ) : null}
      </Link>
    );
  };
  const montarLista = (mini: boolean) => {
    const titulo = (t: string) => (mini ? <hr className="mx-3 my-3 border-separador" /> : <p className="mb-1.5 mt-6 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-carvao-400">{t}</p>);
    return (
      <nav className={`flex flex-col gap-0.5 ${mini ? "items-stretch" : ""}`}>
        {mini ? null : titulo("Atendimento")}
        {linha(CONVERSAS, mini)}
        {linha(POTENCIAIS, mini)}
        {linha(PACIENTES, mini)}
        {linha(RESPOSTAS, mini)}
        {gestao ? (
          <>
            {titulo("Gestão")}
            {linha(ANUNCIOS, mini)}
          </>
        ) : null}
        {administra ? (
          <>
            {titulo("Direção")}
            {linha(EQUIPE, mini)}
            {linha(CONEXAO, mini)}
            {linha(INTEGRACAO, mini)}
            {linha(AUDITORIA, mini)}
          </>
        ) : null}
      </nav>
    );
  };
  const lista = montarLista(false);

  const abas: Item[] = [CONVERSAS, POTENCIAIS, PACIENTES];
  const idx = abas.findIndex((a) => ativo(a.href));
  const colunas = abas.length + 1;
  const indice = mais || idx === -1 ? abas.length : idx;

  return (
    <>
      {/* 💚 o menu do VittaHub (16/12, o dono: "deixar igual ao VittaHub, ainda melhor em tudo"):
          verde-petróleo com o diamante em fio ao fundo, você no alto com os atalhos (senha, tema,
          sair, recolher), as telas em branco com o quadradinho colorido e o quadro "Leads de hoje" no pé */}
      {/* celular: a barra azul-marinho do topo do VittaMed (16/12, o dono: "fora e dentro", "pelo link
          não está redondo"): a cara do sistema também no celular; some com a conversa aberta */}
      {!conversaAberta ? (
        <header className="vc-topo-cel sticky top-0 z-30 flex items-center gap-3 px-4 pb-2.5 pt-[max(10px,env(safe-area-inset-top,0px))] lg:hidden" data-testid="topo-celular">
          <Link href="/painel/conversas" className="flex min-w-0 items-center gap-2.5" aria-label="VittaHub Terapias e Consultas, da Vittalis Saúde">
            <span className="vc-diamante flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]">
              <Image src="/marca/icone-branco.png" alt="" width={128} height={128} className="h-5 w-5" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[15px] font-extrabold tracking-[-0.02em] text-white">VittaHub</span>
              <span className="block text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#efd9a8]">Terapias e Consultas</span>
            </span>
          </Link>
          <span className="ml-auto flex items-center gap-2">
            {leadsHoje ? <span className="vc-topo-leads" title="Leads de hoje">📥 {leadsHoje.total}</span> : null}
            <Avatar nome={nome} cor="#00a9ce" tamanho={34} />
          </span>
        </header>
      ) : null}
      <aside className={`vc-aside vc-menu-vh sticky top-0 hidden h-dvh shrink-0 flex-col pb-3 pt-3 lg:flex ${recolhido ? "w-[76px] px-2.5" : "w-[17rem] px-3"}`} data-recolhido={recolhido ? "1" : "0"} data-testid="menu-lateral">
        {recolhido ? (
          <div className="mb-3 flex flex-col items-center gap-2">
            <Link href="/painel/conversas" className="vc-diamante flex h-11 w-11 items-center justify-center rounded-[14px]" aria-label="VittaHub Terapias e Consultas">
              <Image src="/marca/icone-branco.png" alt="" width={128} height={128} priority className="h-7 w-7" />
            </Link>
            <Avatar nome={nome} cor="#0a9ea8" tamanho={38} />
          </div>
        ) : (
          <>
            <div className="vc-menu-eu mb-3 flex items-center gap-2.5 rounded-[16px] px-2 py-2">
              <span className="relative shrink-0">
                <Avatar nome={nome} cor="#0a9ea8" tamanho={40} />
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#2f7f82]" aria-label="online" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold text-white">{nome.split(" ")[0]}</p>
                <p className="truncate text-[11.5px] text-white/65">{papel}</p>
              </div>
              <Link href="/trocar-senha" className="vc-menu-bt" title="Trocar senha" aria-label="Trocar senha"><Icone nome="chave" className="h-[17px] w-[17px]" /></Link>
              <TemaBotao inicial={tema} compacto />
              <form action={sair}>
                <button className="vc-menu-bt" title="Sair" aria-label="Sair"><Icone nome="sair" className="h-[17px] w-[17px]" /></button>
              </form>
            </div>
            <Link href="/painel/conversas" data-testid="marca" className="vc-menu-marca mb-2 flex items-center gap-3 rounded-[16px] px-3 py-2.5" aria-label="VittaHub Terapias e Consultas, da Vittalis Saúde">
              <span className="vc-diamante flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]">
                <Image src="/marca/icone-branco.png" alt="" width={128} height={128} priority className="h-6 w-6" />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-extrabold tracking-[-0.02em] text-white">VittaHub</span>
                <span className="block text-[11px] font-medium text-white/70">Terapias e Consultas</span>
              </span>
            </Link>
          </>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3">{recolhido ? montarLista(true) : lista}</div>
        {recolhido ? null : <LeadsHoje hoje={leadsHoje} />}
        <div className={`mt-2 flex items-center ${recolhido ? "flex-col gap-1" : "justify-between"}`}>
          <button type="button" onClick={() => gravarRecolhido(!recolhido)} className="vc-menu-bt" title={recolhido ? "Expandir o menu" : "Recolher o menu"} aria-label={recolhido ? "Expandir o menu" : "Recolher o menu"} aria-expanded={!recolhido} data-testid="recolher-menu">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[17px] w-[17px]"><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path d="M9.5 4.5v15" />{recolhido ? <path d="m13.5 10 2 2-2 2" /> : <path d="m16 10-2 2 2 2" />}</svg>
          </button>
          {recolhido ? (
            <>
              <TemaBotao inicial={tema} compacto />
              <Link href="/trocar-senha" className="vc-menu-bt" title={`${nome} · trocar senha`} aria-label="Trocar senha"><Icone nome="chave" className="h-[17px] w-[17px]" /></Link>
              <form action={sair}>
                <button className="vc-menu-bt" title="Sair" aria-label="Sair"><Icone nome="sair" className="h-[17px] w-[17px]" /></button>
              </form>
            </>
          ) : (
            <span className="text-[10.5px] text-white/45">Vittalis Saúde · São Luís</span>
          )}
        </div>
      </aside>

      {/* celular: capsula de vidro */}
      <nav
        aria-label="Telas"
        className={`vidro vc-capsula fixed bottom-[calc(14px+env(safe-area-inset-bottom,0px))] left-[max(16px,env(safe-area-inset-left,0px))] right-[max(16px,env(safe-area-inset-right,0px))] z-40 grid h-16 rounded-[32px] p-1 shadow-[0_12px_34px_-10px_rgb(0_0_0/0.28),inset_0_0_0_0.5px_rgb(255_255_255/0.45)] transition duration-300 ease-mola lg:hidden ${conversaAberta ? "pointer-events-none translate-y-24 opacity-0" : ""}`}
        style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}
      >
        <i
          aria-hidden
          className="vc-capsula-sel absolute bottom-1 left-1 top-1 rounded-[28px] bg-vitta-500/15 transition-transform duration-500 ease-mola"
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


/** 📥 Leads de hoje: o quadro do pé do menu (como no VittaHub), com o número de cada setor. */
function LeadsHoje({ hoje }: { hoje: { total: number; consultas: number; terapias: number; semSetor: number } }) {
  return (
    <Link href="/painel/conversas" className="vc-leads-hoje mt-1 block rounded-[16px] px-3.5 py-3" title="Conversas que chegaram hoje" data-testid="leads-hoje">
      <span className="flex items-baseline justify-between">
        <span className="text-[13px] font-bold text-white">Leads de hoje</span>
        <span className="text-[24px] font-extrabold leading-none tabular-nums text-[#ffd479]">{hoje.total}</span>
      </span>
      <span className="mt-2 grid grid-cols-3 gap-1.5 text-center">
        {[["Consultas", hoje.consultas], ["Terapias", hoje.terapias], ["A definir", hoje.semSetor]].map(([r, n]) => (
          <span key={String(r)} className="rounded-[10px] bg-white/10 px-1 py-1">
            <span className="block text-[14px] font-bold tabular-nums text-white">{n}</span>
            <span className="block truncate text-[10px] text-white/70">{r}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}
