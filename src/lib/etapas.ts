/**
 * 🧭 Etapas do funil de cada conversa (16/12, o dono: "deixar igual ao VittaHub, ainda
 * melhor"): no VittaHub a conversa mostra a régua Prospecção → Fechamento. Aqui é a mesma
 * ideia pra consultas e terapias, com a dica do que fazer pra avançar. A atendente toca na
 * etapa; nada muda sozinho e nada vai pro cliente. Módulo puro (tela e servidor).
 */
export const ETAPAS = [
  { k: "contato", r: "Contato", dica: "Responda rápido, chame pelo nome e pergunte quem é o paciente." },
  { k: "conversa", r: "Necessidade", dica: "Entenda a queixa, a idade e quem indicou; mostre que a família está no lugar certo." },
  { k: "proposta", r: "Proposta", dica: "Explique o atendimento e o investimento e já ofereça duas opções de horário." },
  { k: "agendado", r: "Agendado", dica: "Mande o cartão de agendamento com o endereço e confirme na véspera." },
  { k: "fechado", r: "Fechou", dica: "Família atendida. Ofereça o plano terapêutico ou o retorno." },
  { k: "perdido", r: "Não seguiu", dica: "Anote o porquê numa nota e tente de novo em alguns dias." },
] as const;

export type Etapa = (typeof ETAPAS)[number]["k"];
export const ehEtapa = (v: unknown): v is Etapa => ETAPAS.some((e) => e.k === v);
export const rotuloEtapa = (k: string | null | undefined) => ETAPAS.find((e) => e.k === k)?.r ?? "Contato";
