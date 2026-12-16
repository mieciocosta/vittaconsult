/**
 * 🗓️ CARTÃO OFICIAL DE AGENDAMENTO: a FONTE ÚNICA do texto que o cliente recebe
 * quando a consulta ou a sessão fica marcada. Mesmo formato ditado pelo dono
 * no VittaHub (22/08, 24/08, 27/08, 15/09, 12/11): muda só o título; o corpo,
 * o bloco do endereço, a frase de fechamento e o Instagram são LEI, verbatim.
 * Nunca montar cartão solto em outro ponto: foi assim que o texto derivou lá.
 *
 * Modulo PURO (sem banco, sem server-only): a tela monta a previa na hora e o
 * servidor usa o mesmo codigo. Aqui nada e enviado: o cartao vai pra caixa de
 * escrever e a atendente toca em enviar.
 */

const DIAS_SEM = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

/* Bloco do endereço EXATAMENTE como o dono ditou (27/08): as quatro linhas do
   endereço, uma linha em branco e só então o mapa, com o rótulo dele. */
export const ENDERECO = [
  "🏥 Nosso endereço, Clínica Vittalis Saúde:",
  "Ed. Business Center, Térreo",
  "Av. Cel. Colares Moreira, 3A, Renascença",
  "São Luís/MA",
  "",
  "🗺️ Nosso endereço pelo Google Maps: https://share.google/cJwx0T5DVaCxZyc6I",
];
export const INSTAGRAM = "📸 Acompanhe momentos de cuidado no nosso Instagram: https://www.instagram.com/vittalissaudeslz/";
/* Frase final, ditada pelo dono (15/09). Uma só, pra consulta, terapia, bebê ou adulto. */
export const FECHAMENTO = "Vittalis Saúde cuidando do que mais importa 🩵";
export const LOCAL_CLINICA = "Na Clínica Vittalis Saúde (Renascença)";

/** A mensagem só do endereço (botão 📍 Endereço): nasce do MESMO bloco do cartão. */
export function mensagemEndereco() {
  return [...ENDERECO, "", INSTAGRAM].join("\n");
}

export const ehEmCasa = (txt: string | null | undefined) => /resid|casa|domic/i.test(String(txt ?? ""));
/** O endereço da clínica só entra quando o atendimento é AQUI (lição do VittaHub, 27/08). */
export function ehNaClinica(txt: string | null | undefined) {
  const t = String(txt ?? "").trim();
  if (!t) return true;
  if (ehEmCasa(t)) return false;
  return /cl[íi]nica|vittalis|renascen|consult[óo]rio|business center|colares moreira/i.test(t);
}

export type Assunto = { nome: string; fem: boolean };
/** O título diz do que se trata: consulta, sessão de terapia ou avaliação (ordem do dono, 24/08). */
export function assuntoDoCartao(servico: string | null | undefined, setor?: string | null, profissional?: string | null): Assunto {
  const t = `${servico ?? ""} ${setor ?? ""}`.toLowerCase();
  if (/avalia/.test(t)) return { nome: "avaliação", fem: true };
  if (/terapia|fono|psico|ocupacional|psicomotric|nutri|\baba\b|sess|fisio/.test(t)) return { nome: "sessão de terapia", fem: true };
  if (/consulta|pediatr|retorno|neuro|dermat|psiquiat|m[ée]dic/.test(t) || profissional) return { nome: "consulta", fem: true };
  return { nome: "atendimento", fem: false };
}

export const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "1.500", "1.500,50", "1500.5" do jeito que a equipe digita → número (ou null). */
export function numBR(t: string | number | null | undefined): number | null {
  if (typeof t === "number") return Number.isFinite(t) ? t : null;
  const s = String(t ?? "").replace(/[^\d.,]/g, "").trim();
  if (!s) return null;
  let n: number;
  if (/,\d{1,2}$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
  else if (/\.\d{1,2}$/.test(s) && !/\.\d{3}(\.|$)/.test(s)) n = Number(s.replace(/,/g, ""));
  else n = Number(s.replace(/[.,]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/* 💰 Investimento (ordem do dono, 12/11: "acrescente mais uma linha que é
   investimento, logo depois da data ou do horário"): só no cartão que a
   ATENDENTE manda, nunca em mensagem automática (aqui não existe automática). */
export function linhaInvestimento(inv: string | number | null | undefined, forma?: string | null, parcelas?: number | string | null) {
  if (inv == null || inv === "" || inv === 0) return "";
  const n = numBR(inv);
  let txt = n != null ? reais(n) : String(inv).trim().slice(0, 90);
  if (!txt) return "";
  const f = String(forma ?? "").toLowerCase();
  const p = parseInt(String(parcelas ?? ""), 10);
  if (n != null) {
    if (/cr[ée]d|cart[ãa]o|parcel/.test(f) && p > 1) txt += ` em ${p}x no cartão de crédito`;
    else if (/boleto/.test(f) && p > 1) txt += ` em ${p} boletos`;
    else if (/vista|pix|dinheiro|d[ée]bito|boleto/.test(f)) txt += " à vista";
  }
  return `💰 Investimento: ${txt}`;
}

export type DadosCartao = {
  cliente?: string | null;
  paciente?: string | null;
  adulto?: boolean;
  data?: string | null; // AAAA-MM-DD
  hora?: string | null; // "14:30"
  profissional?: string | null;
  especialidade?: string | null;
  local?: string | null; // vazio = na clínica; "Na residência: Rua X" = em casa
  servico?: string | null;
  investimento?: string | number | null;
  formaPagamento?: string | null;
  parcelas?: number | string | null;
  observacao?: string | null;
  setor?: string | null;
};

export type TipoCartao = "confirmado" | "pre_agendado" | "lembrete_amanha" | "lembrete_hoje";

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const soLetras = (t: string | null | undefined) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").trim();
export const dataBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : iso);
export const diaDaSemana = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? DIAS_SEM[new Date(`${iso}T12:00:00Z`).getUTCDay()] : "");

/** O cartão inteiro. `tipo` muda só o título (e, no pré-agendado, a frase que pede o sim). */
export function montarCartao(d: DadosCartao, tipo: TipoCartao = "confirmado") {
  const a = assuntoDoCartao(d.servico, d.setor, d.profissional);
  const titulo =
    tipo === "lembrete_amanha" ? `🔔 Sua ${a.nome} é amanhã`
    : tipo === "lembrete_hoje" ? `🔔 Sua ${a.nome} é hoje`
    : tipo === "pre_agendado" ? `📌 ${cap(a.nome)} pré-agendad${a.fem ? "a" : "o"}`
    : `✅ ${cap(a.nome)} confirmad${a.fem ? "a" : "o"}`;
  const dataISO = String(d.data ?? "").slice(0, 10);
  const sem = diaDaSemana(dataISO);
  const hora = String(d.hora ?? "").replace(/hs?$/i, "").trim();
  const localTxt = String(d.local ?? "").trim() || LOCAL_CLINICA;
  // nem todo paciente é criança: quando paciente e cliente são a mesma pessoa, o ícone muda
  const adulto = d.adulto === true || (!!d.paciente && !!d.cliente && soLetras(d.paciente) === soLetras(d.cliente));

  const linhas = [titulo, ""];
  linhas.push(`📁 Cliente: ${String(d.cliente || "Cliente").trim().slice(0, 60)}`);
  if (String(d.paciente ?? "").trim()) linhas.push(`${adulto ? "🧑🏻" : "👶🏻"} Paciente: ${String(d.paciente).trim().slice(0, 60)}`);
  linhas.push(`📅 Data: ${dataBR(dataISO)}${sem ? ` ${sem}` : ""}`);
  linhas.push(`🕓 Horário: ${hora ? `${hora}hs` : "______"}`); // sem hora ainda (só na prévia: o envio exige o horário)
  const inv = linhaInvestimento(d.investimento, d.formaPagamento, d.parcelas);
  if (inv) linhas.push(inv);
  if (String(d.profissional ?? "").trim()) {
    const esp = String(d.especialidade ?? "").trim();
    linhas.push(`👩‍⚕️ Profissional: ${String(d.profissional).trim().slice(0, 60)}${esp ? ` (${esp.slice(0, 40)})` : ""}`);
  }
  linhas.push(`📍 Local: ${localTxt.slice(0, 80)}`);
  linhas.push(`📌 Serviço: ${String(d.servico || "Atendimento").trim().slice(0, 80)}`);
  if (String(d.observacao ?? "").trim()) linhas.push(`📝 Observação: ${String(d.observacao).trim().replace(/\s+/g, " ").slice(0, 200)}`);
  if (ehNaClinica(localTxt)) linhas.push("", ...ENDERECO);
  linhas.push("");
  if (tipo === "pre_agendado") linhas.push("Este horário fica reservado para você. Me confirma que está bom que eu fecho na agenda 💙", "");
  linhas.push(FECHAMENTO, "", INSTAGRAM);
  return linhas.join("\n");
}

export type CartaoLido = DadosCartao & { tipo: TipoCartao };

/**
 * Lê o cartão de volta (pra preencher o próximo a partir do que já circulou).
 * Não mude os rótulos 📁/👶🏻/📅/🕓/💰/👩‍⚕️/📍/📌/📝 sem mexer aqui.
 */
export function lerCartao(texto: string | null | undefined): CartaoLido | null {
  const t = String(texto ?? "");
  const data = t.match(/📅 Data:\s*(\d{2})\/(\d{2})\/(\d{4})/);
  const hora = t.match(/🕓 Horário:\s*(\d{1,2}:\d{2})/);
  if (!data || !hora) return null;
  const pega = (re: RegExp) => (t.match(re)?.[1] ?? "").trim() || null;
  const prof = pega(/👩‍⚕️ Profissional:\s*([^\n]+)/);
  const esp = prof?.match(/\(([^)]+)\)\s*$/)?.[1] ?? null;
  const inv = pega(/💰 Investimento:\s*R\$\s*([\d.,]+)/);
  const forma = /no cartão de crédito/.test(t) ? "Crédito" : /boletos/.test(t) ? "Boleto" : /💰 Investimento:[^\n]*à vista/.test(t) ? "À vista" : null;
  const parc = t.match(/💰 Investimento:[^\n]*?em (\d+)(?:x| boletos)/)?.[1];
  return {
    tipo: /^📌/.test(t.trim()) ? "pre_agendado" : /é amanhã/.test(t.split("\n")[0] ?? "") ? "lembrete_amanha" : /é hoje/.test(t.split("\n")[0] ?? "") ? "lembrete_hoje" : "confirmado",
    cliente: pega(/📁 Cliente:\s*([^\n]+)/),
    paciente: pega(/(?:👶🏻|🧑🏻) Paciente:\s*([^\n]+)/),
    adulto: /🧑🏻 Paciente:/.test(t) || undefined,
    data: `${data[3]}-${data[2]}-${data[1]}`,
    hora: hora[1].padStart(5, "0"),
    profissional: prof ? prof.replace(/\s*\([^)]*\)\s*$/, "") : null,
    especialidade: esp,
    local: pega(/📍 Local:\s*([^\n]+)/),
    servico: pega(/📌 Serviço:\s*([^\n]+)/),
    investimento: inv ? numBR(inv) : null,
    formaPagamento: forma,
    parcelas: parc ? Number(parc) : null,
    observacao: pega(/📝 Observação:\s*([^\n]+)/),
  };
}

/** É um cartão oficial? (pra marcar a mensagem e achar o último que circulou) */
export const ehCartao = (texto: string | null | undefined) => lerCartao(texto) != null;
