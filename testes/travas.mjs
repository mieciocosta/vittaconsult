/*
 * A régua das travas contra banimento (lib/travas-regras.ts), sem banco:
 *   node --experimental-strip-types testes/travas.mjs
 * (o gancho abaixo deixa o Node achar "./cartao" sem a extensão .ts, como o Next acha)
 */
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(esp, ctx, prox) {
    try { return await prox(esp, ctx); }
    catch (e) { if (/^\\.\\.?\\//.test(esp) && !/\\.[cm]?[jt]s$/.test(esp)) return prox(esp + ".ts", ctx); throw e; }
  }`));
const { strict: assert } = await import("node:assert");
const r = await import("../src/lib/travas-regras.ts");

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log(`  ✓ ${m}`); };

ok(r.ehPedidoDeParar("parar"), "\"parar\" é pedido de parar");
ok(r.ehPedidoDeParar("Pare de me mandar mensagem"), "\"Pare de me mandar mensagem\" é pedido de parar");
ok(r.ehPedidoDeParar("não quero mais receber"), "\"não quero mais receber\" é pedido de parar");
ok(r.ehPedidoDeParar("SAIR"), "\"SAIR\" é pedido de parar");
ok(!r.ehPedidoDeParar("quero cancelar a consulta de amanhã"), "\"quero cancelar a consulta\" NÃO é pedido de parar");
ok(!r.ehPedidoDeParar("cancelar"), "\"cancelar\" sozinho NÃO é pedido de parar (pode ser a consulta)");
ok(!r.ehPedidoDeParar("Oi, não pare o tratamento do meu filho, por favor, quero continuar com a fono e a psicóloga toda semana"), "frase longa com \"pare\" no meio não conta");

ok(!r.filtroConteudo("Consulta de R$ 450").ok, "modelo com R$ é barrado");
ok(!r.filtroConteudo("Temos uma promoção").ok, "modelo com promoção é barrado");
ok(!r.filtroConteudo("ganhe desconto").ok, "modelo com desconto é barrado");
ok(!r.filtroConteudo("sobre a Ritalina").ok, "modelo com nome comercial de remédio é barrado");
ok(r.filtroConteudo("Mariana, sua consulta com a Dra. Helena é amanhã às 10h").ok, "aviso de atendimento passa");

ok(r.filtroLinks("veja https://www.vittalissaude.com.br/terapias").ok, "link do site da clínica passa");
ok(r.filtroLinks("https://www.instagram.com/vittalissaudeslz/").ok, "o Instagram do cartão oficial passa");
ok(r.filtroLinks("https://share.google/cJwx0T5DVaCxZyc6I").ok, "o Maps do cartão oficial passa");
ok(!r.filtroLinks("olha bit.ly/abc").ok, "link encurtado de fora é barrado");
ok(!r.filtroLinks("https://outrosite.com.br").ok, "link de outro site é barrado");

ok(r.motivoPausa({ qualidade: "GREEN" }) === null, "número verde não pausa");
ok(/MÉDIA/.test(r.motivoPausa({ qualidade: "yellow" }) ?? ""), "qualidade amarela pausa os modelos");
ok(/LIMITED/.test(r.motivoPausa({ qualidade: "GREEN", pode_enviar: "LIMITED" }) ?? ""), "número LIMITED pausa os modelos");
ok(/conta/.test(r.motivoPausa({ conta_alerta: "ACCOUNT_RESTRICTION" }) ?? ""), "aviso grave da conta pausa os modelos");

const slz = (iso) => new Date(iso).getTime();
ok(r.dentroDoHorario(slz("2026-12-21T12:00:00Z")), "segunda 9h de São Luís: horário aberto");
ok(!r.dentroDoHorario(slz("2026-12-21T23:30:00Z")), "segunda 20h30 de São Luís: fechado");
ok(!r.dentroDoHorario(slz("2026-12-20T15:00:00Z")), "domingo: fechado");
ok(r.dentroDoHorario(slz("2026-12-26T21:59:00Z")), "sábado 18h59: aberto");

ok(r.categoriaPermitida("UTILITY") && !r.categoriaPermitida("MARKETING"), "só modelo de utilidade sai");
console.log(`\n✅ ${n} checagens`);
