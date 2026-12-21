/**
 * 🧪 O interruptor do modo de teste, num lugar só (sem banco, sem ciclo de import).
 * Ligado = VITTACONSULT_DEMO=true E o teste ainda não foi encerrado. Encerrado
 * (21/12, ordem do dono: "apaga as conversas de teste, os clientes fakes, deixa
 * tudo limpo") = a limpeza já rodou: o modo de teste nunca mais semeia cliente
 * fictício nem finge a Meta, mesmo que a variável ainda esteja true no Railway.
 */
let encerrado = false;
export const encerrarModoTeste = () => {
  encerrado = true;
};
export const modoTesteEncerrado = () => encerrado;
export const demoLigado = () => !encerrado && String(process.env.VITTACONSULT_DEMO ?? "").trim().toLowerCase() === "true";
