/**
 * A frase pronta de retomada (vai pra caixa de escrever, nunca sai sozinha).
 * Sem valor, sem travessao, com o 1o nome quando existe.
 */
export function fraseRetomada(p: { nome: string; setor: string | null; fezConsulta: boolean; agendado: unknown; paciente: string | null; semResposta: boolean }) {
  const primeiro = p.nome.startsWith("Cliente VC-") ? "" : p.nome.split(/\s+/)[0];
  const ola = primeiro ? `Olá, ${primeiro}! ` : "Olá! ";
  const quem = p.paciente ? ` ${p.paciente.split(/\s+/)[0]}` : "";
  if (p.semResposta) return `${ola}Aqui é da Vittalis Saúde. Vi a sua mensagem e quero te ajudar: me conta um pouquinho mais do que você precisa que eu já vejo o melhor horário pra vocês. 💙`;
  if (p.agendado) return `${ola}Passando pra confirmar que está tudo certo para o atendimento${quem} na Vittalis Saúde. Se precisar de alguma coisa antes, é só me chamar. 💙`;
  if (p.fezConsulta) return `${ola}Como está${quem ? ` o${quem}` : ""} depois do atendimento na Vittalis? Temos o Plano Terapêutico, com as sessões já organizadas e acompanhamento contínuo. Quer que eu te explique como funciona? 💙`;
  if (p.setor === "TERAPIAS") return `${ola}Aqui é da Vittalis Saúde. Você tinha falado com a gente sobre terapia${quem ? ` para o${quem}` : ""}. Ainda posso te ajudar com um horário? Temos vagas esta semana. 💙`;
  return `${ola}Aqui é da Vittalis Saúde. Você tinha falado com a gente sobre uma consulta${quem ? ` para o${quem}` : ""}. Ainda posso te ajudar com um horário? Temos vagas esta semana. 💙`;
}
