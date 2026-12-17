/** Tipos que a tela do chat usa: espelham o que /api/conversas devolve. */
export type Setor = "CONSULTAS" | "TERAPIAS";
export type Papel = "MASTER" | "GESTAO" | "SUPERVISAO" | "ATENDENTE";

export type Conversa = {
  id: string;
  contatoId: string;
  codigo: string;
  nome: string;
  telefone: string;
  setor: Setor | null;
  setorManual: boolean;
  responsavel: { id: string; nome: string; cor: string } | null;
  minha: boolean;
  status: "ABERTA" | "RESOLVIDA";
  naoLidas: number;
  ultimaMensagemEm: string;
  ultimaPrevia: string | null;
  ultimaDirecao: "ENTRADA" | "SAIDA" | null;
  janelaAte: string | null;
  optOut: boolean;
  anuncio: { titulo: string | null; texto: string | null; em: string | null } | null;
  etiquetas: string[];
  etapa: string | null;
};

export type Mensagem = {
  id: string;
  conversaId: string;
  direcao: "ENTRADA" | "SAIDA";
  tipo: "TEXTO" | "IMAGEM" | "AUDIO" | "VIDEO" | "DOCUMENTO" | "FIGURINHA" | "LOCALIZACAO" | "CONTATO" | "MODELO" | "BOTAO" | "NOTA" | "SISTEMA" | "NAO_SUPORTADA";
  texto: string | null;
  midiaId: string | null;
  midiaMime: string | null;
  midiaTamanho: number | null;
  arquivoNome: string | null;
  status: "RECEBIDA" | "PENDENTE" | "ENVIADA" | "ENTREGUE" | "LIDA" | "FALHOU";
  erro: string | null;
  autorNome: string | null;
  autorId: string | null;
  respostaA: string | null;
  waId: string | null;
  reacaoCliente: string | null;
  reacaoEquipe: string | null;
  dados: unknown;
  editada: boolean;
  apagada: boolean;
  criadaEm: string;
};

/** O que a ponte com o VittaMed sabe do paciente por tras do telefone. */
export type PacienteDaConversa = {
  id: string;
  externoId: number | null;
  nome: string;
  idade: string | null;
  responsavel: string | null;
  profissional: string | null;
  classificacao: string | null;
  proximo: { dia: string; hora: string; nomeTipo: string; profissional: string | null; especialidade: string | null; status: string } | null;
  ultimo: { dia: string; nomeTipo: string; presenca: string | null } | null;
  plano: { titulo: string; feitas: number; total: number | null; restantes: number | null; acabando: boolean } | null;
  faltasRecentes: number;
  link: string | null;
};
export type Familia = { pacientes: PacienteDaConversa[] };

export type Eu = { id: string; nome: string; papel: Papel; setores: Setor[] };

export type Caixa = "leads" | "minhas" | "setor" | "resolvidas";

export const ROTULO_SETOR: Record<Setor, string> = { CONSULTAS: "Consultas", TERAPIAS: "Terapias" };

export async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) } });
  const j = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}

/* a cor do avatar sai do nome (sempre a mesma pra mesma pessoa), na paleta quente do VittaHub */
const PALETA_AVATAR = ["#f2672e", "#e8454f", "#14a37f", "#0a9ea8", "#7c5cd6", "#2f7fd8", "#d9822b", "#c2418e"];
export function corDoNome(nome: string) {
  let h = 0;
  for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETA_AVATAR[h % PALETA_AVATAR.length];
}
