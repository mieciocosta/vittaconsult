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

export type Eu = { id: string; nome: string; papel: Papel; setores: Setor[] };

export type Caixa = "leads" | "minhas" | "setor" | "resolvidas";

export const ROTULO_SETOR: Record<Setor, string> = { CONSULTAS: "Consultas", TERAPIAS: "Terapias" };

export async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) } });
  const j = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}
