import type { SVGProps } from "react";

/**
 * Conjunto proprio de icones em traco fino — combina com o desenho da
 * logo da Vittalis, que tambem e um diamante em contorno.
 */

const padrao: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export type NomeIcone =
  | "painel"
  | "familia"
  | "seringa"
  | "calendario"
  | "plano"
  | "relogio"
  | "alerta"
  | "casa"
  | "moeda"
  | "pino"
  | "grafico"
  | "menu"
  | "sair"
  | "chave"
  | "celular"
  | "compartilhar"
  | "adicionar"
  | "pontos"
  | "busca"
  | "vazio"
  | "diamante"
  | "cofre"
  | "marcacao"
  | "sol"
  | "lua"
  | "auto"
  | "carteira"
  | "microfone"
  | "brilho"
  | "seta"
  | "check"
  | "volta"
  | "recibo"
  | "entrada"
  | "mais"
  | "conversa"
  | "enviar"
  | "clipe"
  | "play"
  | "pausa"
  | "lixeira"
  | "parar"
  | "nota"
  | "whatsapp"
  | "usuario"
  | "equipe"
  | "voltar"
  | "fechar"
  | "transferir"
  | "arquivo"
  | "camera"
  | "video"
  | "configuracoes"
  | "olho"
  | "olhoFechado"
  | "telefone"
  | "funil";

const CAMINHOS: Record<NomeIcone, React.ReactNode> = {
  conversa: (
    <>
      <path d="M21 12a8 8 0 0 1-11.7 7.1L4 20.5l1.5-4.6A8 8 0 1 1 21 12z" />
      <path d="M8.5 11.5h7M8.5 14.5h4.5" />
    </>
  ),
  enviar: <path d="M4 12 20 4l-4 16-4.5-6.5L4 12z" />,
  clipe: <path d="m20.5 11.5-8.3 8.3a5.2 5.2 0 0 1-7.4-7.4l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.6 1.6 0 0 1-2.3-2.3l7.9-7.9" />,
  play: <path d="M7 4.5v15l12-7.5L7 4.5z" fill="currentColor" stroke="none" />,
  pausa: (
    <>
      <rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  lixeira: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
    </>
  ),
  parar: <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" />,
  nota: (
    <>
      <path d="M5 4h11l3 3v13H5z" />
      <path d="M9 12h6M9 16h4" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.5 20.5l4.3-1.1A8.5 8.5 0 1 0 12 3.5z" />
      <path d="M9.2 8.3c.3-.4.6-.4.9-.4l.6 1.4c.1.3 0 .5-.2.7l-.4.5c.6 1.1 1.5 2 2.7 2.6l.5-.5c.2-.2.5-.3.7-.2l1.4.7c0 .3 0 .6-.3.9-.5.6-1.2.9-2 .7a7.3 7.3 0 0 1-4.6-4.6c-.2-.8.1-1.4.7-1.8z" />
    </>
  ),
  usuario: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  equipe: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <circle cx="17" cy="9.5" r="2.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M15.5 20a4.5 4.5 0 0 1 6 -3.8" />
    </>
  ),
  voltar: <path d="m15 5-7 7 7 7" />,
  fechar: <path d="M6 6l12 12M18 6 6 18" />,
  transferir: (
    <>
      <path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5" />
    </>
  ),
  arquivo: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z" />
      <circle cx="12" cy="13" r="3.2" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="6.5" width="13" height="11" rx="2" />
      <path d="m16 10.5 5-2.5v8l-5-2.5" />
    </>
  ),
  configuracoes: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  painel: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </>
  ),
  familia: (
    <>
      <circle cx="9" cy="7.5" r="3.2" />
      <path d="M15.8 4.6a3.2 3.2 0 0 1 0 5.9" />
      <path d="M16 20.5v-1.2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1.2" />
      <path d="M22 20.5v-1.2a3.6 3.6 0 0 0-2.8-3.5" />
    </>
  ),
  seringa: (
    <>
      <path d="m17.5 2.5 4 4" />
      <path d="m20.5 4.5-7 7" />
      <path d="M15.5 6.5 6 16v4h4l9.5-9.5z" />
      <path d="m10 11 2.2 2.2M8 13l2.2 2.2" />
    </>
  ),
  calendario: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M7.5 14.5h3M7.5 17.5h6" />
    </>
  ),
  plano: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
    </>
  ),
  relogio: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  alerta: (
    <>
      <path d="M12 3.8 2.8 19.2a1.4 1.4 0 0 0 1.2 2.1h16a1.4 1.4 0 0 0 1.2-2.1z" />
      <path d="M12 9.5v4.2M12 17.4h.01" />
    </>
  ),
  casa: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.8v9.4a1.3 1.3 0 0 0 1.3 1.3h10.4a1.3 1.3 0 0 0 1.3-1.3V9.8" />
      <path d="M9.8 20.5v-5.8h4.4v5.8" />
    </>
  ),
  moeda: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.6 9.2a2.8 2.8 0 0 0-2.6-1.5c-1.5 0-2.6.9-2.6 2.1 0 2.9 5.5 1.5 5.5 4.4 0 1.3-1.2 2.2-2.9 2.2a3 3 0 0 1-2.8-1.6" />
      <path d="M12 6v1.7M12 16.4V18" />
    </>
  ),
  pino: (
    <>
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.6" />
    </>
  ),
  grafico: (
    <>
      <path d="M3.5 20.5h17" />
      <path d="M7 20.5v-6M12 20.5V8M17 20.5v-9" />
    </>
  ),
  menu: <path d="M4 6.5h16M4 12h16M4 17.5h16" />,
  chave: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m10.8 12.2 8.7-8.7" />
      <path d="m16.5 6.5 2.5 2.5" />
      <path d="m14 9 2 2" />
    </>
  ),
  celular: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.6" />
      <path d="M10.5 18.5h3" />
      <path d="M12 7.5v6.5" />
      <path d="m9.5 11.5 2.5 2.5 2.5-2.5" />
    </>
  ),
  compartilhar: (
    <>
      <path d="M8.5 8.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8.5a2 2 0 0 0-2-2h-1.5" />
      <path d="M12 14.5V2.8" />
      <path d="m8.5 6.2 3.5-3.5 3.5 3.5" />
    </>
  ),
  adicionar: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  olho: (
    <>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  olhoFechado: (
    <>
      <path d="M3.5 9.5c2 2.6 4.8 4 8.5 4s6.5-1.4 8.5-4" />
      <path d="m6 12.6-1.6 2.4M12 13.5v2.8M18 12.6l1.6 2.4" />
    </>
  ),
  telefone: (
    <path d="M7.2 3.5h-2a1.7 1.7 0 0 0-1.7 1.9 16.5 16.5 0 0 0 15.1 15.1 1.7 1.7 0 0 0 1.9-1.7v-2a1.5 1.5 0 0 0-1.2-1.5l-3-.6a1.5 1.5 0 0 0-1.4.5l-1.2 1.3a12.5 12.5 0 0 1-5.8-5.8L9.2 9.5a1.5 1.5 0 0 0 .5-1.4l-.6-3a1.5 1.5 0 0 0-1.5-1.2Z" />
  ),
  funil: (
    <path d="M4 5h16l-6.2 7.4v5.1l-3.6 1.8v-6.9Z" />
  ),
  pontos: (
    <>
      <circle cx="12" cy="5" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="19" r="1.2" fill="currentColor" />
    </>
  ),
  sair: (
    <>
      <path d="M9.5 20.5H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h3.5" />
      <path d="M15.5 16.5 20 12l-4.5-4.5" />
      <path d="M20 12H9.5" />
    </>
  ),
  busca: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.9-3.9" />
    </>
  ),
  vazio: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14.5s1.2-1.4 3.5-1.4 3.5 1.4 3.5 1.4" />
      <path d="M9 9.5h.01M15 9.5h.01" />
    </>
  ),
  diamante: (
    <>
      <path d="M5 4h14l3 5-10 11L2 9z" />
      <path d="M2 9h20M8 4l-2 5 6 11 6-11-2-5" />
    </>
  ),
  cofre: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 8.4V7m0 10v-1.4m3.6-3.6H17m-10 0h1.4" />
    </>
  ),
  sol: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  lua: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  auto: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </>
  ),
  carteira: (
    <>
      <path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11" />
      <path d="M16 13.5h.01" />
    </>
  ),
  microfone: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </>
  ),
  brilho: (
    <>
      <path d="M12 3l1.9 4.9L19 9.6l-5.1 1.6L12 16l-1.9-4.8L5 9.6l5.1-1.7z" />
      <path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
    </>
  ),
  seta: <path d="M9 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  volta: (
    <>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </>
  ),
  recibo: (
    <>
      <path d="M6.5 3h11v18l-2.75-1.8L12 21l-2.75-1.8L6.5 21z" />
      <path d="M9.5 8h5M9.5 12h5" />
    </>
  ),
  entrada: <path d="M12 19V5M6 11l6-6 6 6" />,
  mais: (
    <>
      <circle cx="5.5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18.5" cy="12" r="1.2" />
    </>
  ),
  marcacao: (
    <>
      <path d="M8 3v3.5M16 3v3.5" />
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17" />
      <path d="M9 14.5l2.2 2.2 4-4.2" />
    </>
  ),
};

export function Icone({
  nome,
  className = "h-5 w-5",
}: {
  nome: NomeIcone;
  className?: string;
}) {
  return (
    <svg {...padrao} className={className} aria-hidden="true">
      {CAMINHOS[nome]}
    </svg>
  );
}
