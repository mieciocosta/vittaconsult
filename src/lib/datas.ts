/**
 * Datas no relogio de Sao Luis (UTC-3 fixo, sem horario de verao).
 *
 * Regra que custou caro no VittaHub: `toISOString()` para "hoje" vira o dia
 * seguinte depois das 21h. Todo "dia" daqui sai destas funcoes.
 */
const FUSO_MS = 3 * 3600 * 1000;

/** AAAA-MM-DD de hoje em Sao Luis. */
export function hojeISO(agora = new Date()) {
  return new Date(agora.getTime() - FUSO_MS).toISOString().slice(0, 10);
}

/** Meia-noite (00:00 de Sao Luis) do dia, como Date em UTC. */
export function inicioDoDia(dia = hojeISO()) {
  return new Date(`${dia}T03:00:00.000Z`);
}

/** Dia de Sao Luis de um instante. */
export function diaDe(d: Date) {
  return hojeISO(d);
}

const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

/** "14:32" em Sao Luis. */
export function hora(d: Date | string) {
  const t = new Date(new Date(d).getTime() - FUSO_MS);
  return t.toISOString().slice(11, 16);
}

/** "Hoje", "Ontem", "segunda-feira" (ate 6 dias) ou "14/12/2026". */
export function rotuloDia(d: Date | string, agora = new Date()) {
  const dia = diaDe(new Date(d));
  const hoje = hojeISO(agora);
  if (dia === hoje) return "Hoje";
  const diff = Math.round((inicioDoDia(hoje).getTime() - inicioDoDia(dia).getTime()) / 86400000);
  if (diff === 1) return "Ontem";
  if (diff > 1 && diff < 7) {
    const sem = new Date(`${dia}T12:00:00Z`).getUTCDay();
    return DIAS[sem];
  }
  const [a, m, dd] = dia.split("-");
  return `${dd}/${m}/${a}`;
}

/**
 * Rotulo de um DIA puro ("2026-12-22", de uma coluna @db.Date), olhando pra
 * frente e pra tras: "Hoje", "Amanhã", "Ontem", "quinta-feira" (ate 6 dias
 * pra frente ou pra tras) ou "22/12". Nunca passa por `new Date(dia)`, que
 * leria a data como UTC e viraria o dia anterior em Sao Luis.
 */
export function rotuloData(dia: string, agora = new Date()) {
  const hoje = hojeISO(agora);
  if (dia === hoje) return "Hoje";
  const diff = Math.round((inicioDoDia(dia).getTime() - inicioDoDia(hoje).getTime()) / 86400000);
  if (diff === 1) return "Amanhã";
  if (diff === -1) return "Ontem";
  if (Math.abs(diff) < 7) {
    const sem = DIAS[new Date(`${dia}T12:00:00Z`).getUTCDay()];
    return diff > 0 ? sem : `${sem} passada`.replace("sábado passada", "sábado passado").replace("domingo passada", "domingo passado");
  }
  const [, m, dd] = dia.split("-");
  return `${dd}/${m}`;
}

/** O que aparece na lista: a hora se foi hoje, "Ontem", o dia da semana ou a data curta. */
export function quandoCurto(d: Date | string, agora = new Date()) {
  const r = rotuloDia(d, agora);
  if (r === "Hoje") return hora(d);
  if (r.includes("/")) return r.slice(0, 5);
  return r === "Ontem" ? r : r.split("-")[0];
}

/** "há 3 min", "há 2 h", "há 4 dias". */
export function haQuanto(d: Date | string, agora = new Date()) {
  const min = Math.max(0, Math.round((agora.getTime() - new Date(d).getTime()) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}
