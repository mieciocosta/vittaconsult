import Link from "next/link";
import type { ReactNode } from "react";
import { Icone, type NomeIcone } from "./icones";

export function Etiqueta({ children, cor }: { children: ReactNode; cor: string }) {
  return <span className={`etiqueta ${cor}`}>{children}</span>;
}

export function Cartao({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`cartao ${className}`}>{children}</div>;
}

export function TituloSecao({
  titulo,
  descricao,
  acao,
}: {
  titulo: string;
  descricao?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[32px] font-bold leading-[1.1] tracking-[-0.025em] text-carvao-900 sm:text-[34px]">
          {titulo}
        </h1>
        {descricao ? <p className="mt-1 text-[15px] text-carvao-500">{descricao}</p> : null}
      </div>
      {acao}
    </div>
  );
}

export function CabecalhoCartao({
  titulo,
  descricao,
  acao,
}: {
  titulo: string;
  descricao?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-carvao-900">{titulo}</h2>
        {descricao ? <p className="mt-0.5 text-xs text-carvao-500">{descricao}</p> : null}
      </div>
      {acao}
    </div>
  );
}

const TONS_KPI = {
  neutro: { valor: "text-carvao-900", chip: "bg-carvao-100 text-carvao-600", barra: "bg-carvao-300" },
  marca: { valor: "text-vitta-700", chip: "bg-vitta-50 text-vitta-600", barra: "bg-vitta-500" },
  bom: { valor: "text-emerald-600", chip: "bg-emerald-50 text-emerald-600", barra: "bg-emerald-500" },
  alerta: { valor: "text-amber-600", chip: "bg-amber-50 text-amber-600", barra: "bg-amber-500" },
  critico: { valor: "text-rose-600", chip: "bg-rose-50 text-rose-600", barra: "bg-rose-500" },
  ouro: { valor: "text-ouro-600", chip: "bg-ouro-50 text-ouro-600", barra: "bg-ouro-500" },
} as const;

export type TomKpi = keyof typeof TONS_KPI;

export function Kpi({
  rotulo,
  valor,
  detalhe,
  icone,
  tom = "neutro",
  href,
}: {
  rotulo: string;
  valor: string | number;
  detalhe?: string;
  icone: NomeIcone;
  tom?: TomKpi;
  href?: string;
}) {
  const t = TONS_KPI[tom];
  const conteudo = (
    <>
      <span className={`${t.barra} trilho-status opacity-70`} />
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase leading-tight tracking-[0.06em] text-carvao-400 sm:text-[11px] sm:tracking-[0.08em]">
          {rotulo}
        </p>
        <span className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:flex ${t.chip}`}>
          <Icone nome={icone} className="h-4 w-4" />
        </span>
      </div>
      <p className={`mt-3 text-[26px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[32px] ${t.valor}`}>
        {valor}
      </p>
      {detalhe ? <p className="mt-2 text-xs leading-snug text-carvao-500">{detalhe}</p> : null}
    </>
  );

  const classes = "relative overflow-hidden p-4 pl-5";
  return href ? (
    <Link href={href} className={`cartao-interativo block ${classes}`}>
      {conteudo}
    </Link>
  ) : (
    <div className={`cartao ${classes}`}>{conteudo}</div>
  );
}

/** Iniciais ignorando titulos: "Enf. Raylane Sousa" vira RS, nao ES. */
function iniciais(nome: string) {
  const partes = nome
    .trim()
    .split(/\s+/)
    .filter((parte) => parte && !/^(enf|dr|dra|sr|sra|prof)\.?$/i.test(parte));
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

export function Avatar({
  nome,
  cor = "#00b8c0",
  tamanho = 36,
}: {
  nome: string;
  cor?: string;
  tamanho?: number;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-superficie"
      style={{
        background: `linear-gradient(135deg, ${cor} 0%, ${cor}cc 100%)`,
        width: tamanho,
        height: tamanho,
        fontSize: Math.round(tamanho * 0.36),
      }}
      title={nome}
    >
      {iniciais(nome)}
    </span>
  );
}

export function Vazio({
  titulo,
  descricao,
  icone = "vazio",
}: {
  titulo: string;
  descricao?: string;
  icone?: NomeIcone;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-carvao-200 bg-carvao-50/60 px-6 py-14 text-center">
      <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-superficie text-carvao-300 shadow-suave">
        <Icone nome={icone} className="h-5 w-5" />
      </span>
      <p className="text-sm font-semibold text-carvao-700">{titulo}</p>
      {descricao ? <p className="max-w-sm text-sm text-carvao-500">{descricao}</p> : null}
    </div>
  );
}

export function BarraProgresso({
  valor,
  tom = "marca",
}: {
  valor: number;
  tom?: "marca" | "risco" | "ouro";
}) {
  const cor =
    tom === "risco"
      ? "bg-gradient-to-r from-rose-400 to-rose-500"
      : tom === "ouro"
        ? "bg-gradient-to-r from-ouro-400 to-ouro-500"
        : "bg-gradient-to-r from-vitta-400 to-vitta-600";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-carvao-100">
      <div
        className={`h-full rounded-full transition-all duration-700 ${cor}`}
        style={{ width: `${Math.min(100, Math.max(0, valor))}%` }}
      />
    </div>
  );
}

/** Anel de progresso — usado na aderencia, onde o numero e a estrela. */
export function Anel({
  valor,
  tamanho = 128,
  tom = "marca",
}: {
  valor: number;
  tamanho?: number;
  tom?: "marca" | "risco";
}) {
  const traco = 10;
  const raio = (tamanho - traco) / 2;
  const volta = 2 * Math.PI * raio;
  const preenchido = (Math.min(100, Math.max(0, valor)) / 100) * volta;
  const cor = tom === "risco" ? "#f43f5e" : "#00b8c0";

  return (
    <div className="relative" style={{ width: tamanho, height: tamanho }}>
      <svg width={tamanho} height={tamanho} className="-rotate-90">
        <circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={raio}
          fill="none"
          stroke="var(--color-carvao-100)"
          strokeWidth={traco}
        />
        <circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={raio}
          fill="none"
          stroke={cor}
          strokeWidth={traco}
          strokeLinecap="round"
          strokeDasharray={`${preenchido} ${volta}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[28px] font-bold leading-none tracking-[-0.03em] tabular-nums text-carvao-900">
          {valor}
          <span className="text-base font-semibold text-carvao-400">%</span>
        </span>
      </div>
    </div>
  );
}
