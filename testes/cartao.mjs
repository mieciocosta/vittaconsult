/*
 * A regua do cartao oficial (lib/cartao.ts), sem banco e sem navegador:
 *   node testes/cartao.mjs
 */
import { strict as assert } from "node:assert";
import { montarCartao, lerCartao, mensagemEndereco, numBR, ENDERECO, FECHAMENTO, INSTAGRAM } from "../src/lib/cartao.ts";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log(`  ✓ ${m}`); };

const d = { cliente: "Mariana Exemplo", paciente: "Theo Exemplo", data: "2026-12-22", hora: "10:30", profissional: "Dra. Helena Exemplo", especialidade: "Neuropediatria", servico: "Retorno de Neuropediatria", investimento: "1.500,00", formaPagamento: "Crédito", parcelas: 3 };
const t = montarCartao(d);
ok(t.startsWith("✅ Consulta confirmada\n\n📁 Cliente: Mariana Exemplo\n👶🏻 Paciente: Theo Exemplo\n📅 Data: 22/12/2026 Terça-feira\n🕓 Horário: 10:30hs\n💰 Investimento: R$ 1.500,00 em 3x no cartão de crédito\n👩‍⚕️ Profissional: Dra. Helena Exemplo (Neuropediatria)\n📍 Local: Na Clínica Vittalis Saúde (Renascença)\n📌 Serviço: Retorno de Neuropediatria\n"), "cartão de consulta na ordem ditada");
ok(t.includes(ENDERECO.join("\n")) && t.endsWith(`${FECHAMENTO}\n\n${INSTAGRAM}`), "endereço, fechamento e Instagram verbatim");
const lido = lerCartao(t);
ok(lido.data === "2026-12-22" && lido.hora === "10:30" && lido.profissional === "Dra. Helena Exemplo" && lido.especialidade === "Neuropediatria" && lido.investimento === 1500 && lido.formaPagamento === "Crédito" && lido.parcelas === 3 && lido.tipo === "confirmado", "lerCartao devolve o que montarCartao escreveu");
ok(montarCartao(d, "pre_agendado").startsWith("📌 Consulta pré-agendada") && montarCartao(d, "pre_agendado").includes("Me confirma que está bom que eu fecho na agenda 💙"), "pré-agendado pede o sim");
ok(montarCartao(d, "lembrete_amanha").startsWith("🔔 Sua consulta é amanhã") && lerCartao(montarCartao(d, "lembrete_hoje")).tipo === "lembrete_hoje", "lembretes: amanhã e hoje");
const casa = montarCartao({ ...d, local: "Na residência: Rua das Flores, 10", servico: "Sessão de fonoaudiologia" });
ok(casa.startsWith("✅ Sessão de terapia confirmada") && !casa.includes("🏥 Nosso endereço") && casa.includes("📍 Local: Na residência: Rua das Flores, 10"), "em casa: título de terapia e SEM o endereço da clínica");
ok(montarCartao({ ...d, servico: "Avaliação neuropsicológica" }).startsWith("✅ Avaliação confirmada"), "avaliação tem título próprio");
const adulto = montarCartao({ cliente: "Carlos Exemplo", paciente: "Carlos Exemplo", data: "2026-12-22", hora: "9:00", servico: "Consulta com dermatologista" });
ok(adulto.includes("🧑🏻 Paciente: Carlos Exemplo") && adulto.includes("🕓 Horário: 9:00hs"), "paciente = cliente vira adulto");
ok(!montarCartao({ ...d, investimento: "" }).includes("💰") && !montarCartao({ ...d, paciente: "" }).includes("Paciente:"), "sem valor e sem paciente as linhas somem");
ok(montarCartao({ ...d, investimento: 450, formaPagamento: "Pix" }).includes("💰 Investimento: R$ 450,00 à vista"), "Pix = à vista");
ok(montarCartao({ ...d, observacao: "Trazer  os exames\nanteriores" }).includes("📝 Observação: Trazer os exames anteriores"), "observação numa linha");
ok(numBR("1.500") === 1500 && numBR("1.500,50") === 1500.5 && numBR("1500.5") === 1500.5 && numBR("abc") === null, "numBR lê o jeito brasileiro");
ok(lerCartao("Oi, tudo bem?") === null, "texto comum não é cartão");
ok(mensagemEndereco() === [...ENDERECO, "", INSTAGRAM].join("\n"), "mensagem do endereço nasce do mesmo bloco");
console.log(`\n${n} ok`);
