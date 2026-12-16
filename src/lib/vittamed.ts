import "server-only";

/**
 * Ponte com o VittaMed, o sistema onde paciente, agenda, sessoes e planos
 * NASCEM. Mesma arquitetura do VittaGestão com o VittaSys: quem chama o
 * VittaMed e ESTE servidor, com o token compartilhado no header
 * `x-integracao-token`; o navegador nunca ve a credencial.
 *
 * SOMENTE LEITURA. Marcar, atender e evoluir continuam sendo la. Agenda em
 * dois lugares vira marcacao dobrada; dado clinico copiado e risco a mais.
 *
 * Sem VITTAMED_API_URL e INTEGRACAO_TOKEN no Railway tudo responde
 * `configurado: false`, dizendo o que falta, nunca em silencio.
 * Contrato: docs/integracao-vittamed.md (espelho do docs/ do VittaMed).
 */

const AVISO = "A ligação com o VittaMed ainda não foi ligada. Não é defeito: falta cadastrar o endereço da API e a chave de integração nas variáveis do Railway.";

const url = () => String(process.env.VITTAMED_API_URL ?? "").trim().replace(/\/+$/, "");
const token = () => String(process.env.INTEGRACAO_TOKEN ?? "").trim();

export function pontePronta() {
  return !!url() && token().length >= 16;
}

export function faltaConfigurar(): string[] {
  return [
    !url() ? "VITTAMED_API_URL (endereço do VittaMed, ex.: https://vittamed.vittalissaude.com.br)" : null,
    token().length < 16 ? "INTEGRACAO_TOKEN (chave compartilhada, 16+ caracteres, igual no VittaMed)" : null,
  ].filter(Boolean) as string[];
}

/** Link da ficha do paciente no VittaMed (pra tela, sem token). */
export function linkFichaVittamed(externoId: number) {
  return url() ? `${url()}/pacientes/${externoId}` : null;
}

export type RespostaPonte<T> =
  | { ok: true; configurado: true; dados: T }
  | { ok: false; configurado: false; aviso: string; falta: string[] }
  | { ok: false; configurado: true; erro: string };

async function chamar<T>(caminho: string, corpo?: unknown): Promise<RespostaPonte<T>> {
  if (!pontePronta()) return { ok: false, configurado: false, aviso: AVISO, falta: faltaConfigurar() };
  try {
    const r = await fetch(`${url()}${caminho}`, {
      method: corpo === undefined ? "GET" : "POST",
      headers: { "x-integracao-token": token(), ...(corpo === undefined ? {} : { "content-type": "application/json" }) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      return { ok: false, configurado: true, erro: `VittaMed respondeu ${r.status}${txt ? `: ${txt.slice(0, 140)}` : ""}` };
    }
    return { ok: true, configurado: true, dados: (await r.json()) as T };
  } catch (e) {
    return { ok: false, configurado: true, erro: `Não consegui falar com o VittaMed. ${(e as Error).message}` };
  }
}

export type StatusVittamed = { ok: boolean; sistema: string; hoje: string; pacientes: number; profissionais: number; planos_ativos: number };
export type ProfissionalVittamed = { id: number; nome: string; perfil: string | null; especialidades: string[]; cor: string | null; ativo: boolean };
export type PacienteVittamed = {
  id: number; nome: string; nascimento: string | null; sexo: string | null; responsavel: string | null; telefone: string; telefone_paciente: string | null;
  bairro: string | null; cidade: string | null; classificacao: string | null; profissional_responsavel_id: number | null; profissionais_junto: number[];
  em_acompanhamento: boolean; tem_foto: boolean; ativo: boolean; criado_em: string; atualizado_em: string;
};
export type AtendimentoVittamed = {
  id: number; paciente_id: number; profissional_id: number; data: string; hora: string; hora_fim: string | null; tipo: string; nome_tipo: string;
  status: string; presenca: string | null; sessao_numero: number | null; local: string | null; setor: string; especialidade: string | null; atualizado_em: string;
};
export type PlanoVittamed = {
  id: number; paciente_id: number; profissional_id: number; titulo: string; especialidade: string | null; total_sessoes: number | null; feitas: number;
  restantes: number | null; acabando: boolean; frequencia_semanal: number | null; inicio: string | null; fim: string | null; status: string; local: string | null; atualizado_em: string;
};

export const statusPonte = () => chamar<StatusVittamed>("/api/integracao/status");
export const listarProfissionais = () => chamar<{ itens: ProfissionalVittamed[] }>("/api/integracao/profissionais");
export const listarPacientes = (pagina: number, desde?: string | null) =>
  chamar<{ total: number; pagina: number; por: number; itens: PacienteVittamed[] }>(`/api/integracao/pacientes?pagina=${pagina}&por=300${desde ? `&desde=${encodeURIComponent(desde)}` : ""}`);
export const listarAtendimentos = (de: string, ate: string) => chamar<{ itens: AtendimentoVittamed[] }>(`/api/integracao/atendimentos?de=${de}&ate=${ate}`);
export type UsuarioVittamed = { id: number; nome: string; email: string | null; cpf: string | null; perfil: string | null; ativo: boolean };
/** A equipe do VittaMed que NÃO é profissional de saúde (recepção, coordenação, financeiro, administração). */
export const listarUsuarios = () => chamar<{ itens: UsuarioVittamed[] }>("/api/integracao/usuarios");
export const listarPlanos = () => chamar<{ itens: PlanoVittamed[] }>("/api/integracao/planos?todos=1");

/**
 * 🔐 Entrada pela ponte: pede ao VittaMed um bilhete de 60 s pra quem esta
 * logado AQUI entrar la ja logado (mesmo e-mail nos dois). O navegador nunca
 * ve o token da ponte; recebe so a URL de entrada. Sem conta la = `erro`.
 */
/** Pede o bilhete de entrada com o MESMO login da tela do VittaMed: CPF (só dígitos) ou e-mail. `email` vai junto pra um VittaMed antigo que só conhece o e-mail. */
export type ContaVittamed = { id: number; nome: string; email: string | null; cpf: string | null; perfil: string | null };
/** Confere CPF (ou e-mail) e senha NO VittaMed: a senha vai pra lá e volta só sim/não com a conta. Nunca é guardada aqui. */
export const conferirAcesso = (login: string, senha: string) => chamar<{ ok: boolean; usuario: ContaVittamed }>("/api/integracao/conferir-acesso", { login, senha, origem: "vittaconsult" });
export const pedirAcesso = (login: string, destino: string) => chamar<{ url: string; valida_s: number }>("/api/integracao/acesso", { login, email: login.includes("@") ? login : undefined, destino, origem: "vittaconsult" });
