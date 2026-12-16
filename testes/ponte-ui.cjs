/*
 * Teste da ponte com o VittaMed num Chromium de verdade.
 *
 * Duas rodadas, cada uma com banco NOVO e o servidor subindo de novo:
 *   A) VITTACONSULT_DEMO=true SEM a ponte: a carteira ficticia nasce sozinha,
 *      a faixa do paciente aparece na conversa, Pacientes e Integracao mostram
 *      o modo de teste.
 *   B) VITTAMED_API_URL apontando pro VittaMed simulado (testes/mock-vittamed.cjs)
 *      e INTEGRACAO_TOKEN: Sincronizar agora traz os pacientes do mock, a faixa
 *      muda pro paciente de la, Pacientes lista e liga a conversa.
 *
 *   RODADA=A|B BASE=http://localhost:3077 FOTOS=/tmp/fotos MOCK=http://localhost:5711 node testes/ponte-ui.cjs
 * Na rodada B a conta da direcao ja tem a senha do chat-ui (SENHA=...) ou cria na hora.
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE || "http://localhost:3077";
const MOCK = process.env.MOCK || "http://localhost:5711";
const RODADA = process.env.RODADA || "A";
const FOTOS = process.env.FOTOS || path.join(__dirname, "fotos");
fs.mkdirSync(FOTOS, { recursive: true });
const SENHA_NOVA = "Teste-Vitta-2026!";
let ok = 0;
const erros = [];
const confere = (c, m) => {
  if (c) ok++;
  else erros.push(m);
  console.log(`  ${c ? "✓" : "✗"} ${m}`);
};

async function entrar(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  await page.fill("#email", "miecio");
  await page.fill("#senha", "vittalis123");
  await page.click("button[type=submit]");
  // a senha provisoria so vale no 1o login da rodada; depois e a nova
  await page.waitForURL(/trocar-senha|painel/, { timeout: 8000 }).catch(async () => {
    await page.fill("#senha", SENHA_NOVA);
    await page.click("button[type=submit]");
    await page.waitForURL(/painel/, { timeout: 20000 });
  });
  if (/trocar-senha/.test(page.url())) {
    await page.fill("#atual", "vittalis123");
    await page.fill("#nova", SENHA_NOVA);
    await page.fill("#confirma", SENHA_NOVA);
    await page.click("button[type=submit]");
    await page.waitForURL(/painel/, { timeout: 20000 });
  }
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1380, height: 860 }, deviceScaleFactor: 1, timezoneId: "America/Fortaleza", locale: "pt-BR" });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && pageErrors.push(m.text()));
  await entrar(page);

  if (RODADA === "A") {
    // a carteira ficticia do modo de teste
    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=paciente]", { timeout: 15000 });
    const n = await page.locator("[data-testid=paciente]").count();
    confere(n === 3, `Pacientes lista a carteira fictícia (${n} = 3)`);
    confere(await page.locator("text=Davi Exemplo").isVisible(), "Davi Exemplo aparece");
    confere(await page.locator("text=acabando").first().isVisible(), "plano de fono marcado como acabando");
    confere((await page.locator("a:has-text('Abrir conversa')").count()) === 3, "cada paciente tem o botão Abrir conversa (telefone casou)");
    await page.screenshot({ path: path.join(FOTOS, "p1-pacientes-demo.png"), fullPage: true });
    await page.click("button:has-text('Plano acabando')");
    confere((await page.locator("[data-testid=paciente]").count()) === 1, "filtro Plano acabando deixa 1");
    await page.fill("input[aria-label='Buscar paciente']", "theo");
    await page.click("button:has-text('Todos')");
    confere((await page.locator("[data-testid=paciente]").count()) === 1 && (await page.locator("text=Theo Exemplo").isVisible()), "busca por nome acha o Theo");

    // a faixa na conversa da Mariana (…0001 = Theo, retorno marcado)
    await page.fill("input[aria-label='Buscar paciente']", "theo");
    await page.click("a:has-text('Abrir conversa')");
    await page.waitForSelector("[data-testid=faixa-familia]", { timeout: 15000 });
    const faixa = await page.locator("[data-testid=faixa-familia]").innerText();
    confere(/Paciente: Theo Exemplo/.test(faixa), "faixa diz quem é o paciente");
    confere(/4 anos/.test(faixa), "idade calculada (4 anos)");
    confere(/Próximo:.*Retorno/.test(faixa), "próximo atendimento na faixa");
    confere(/Dra\. Helena Exemplo/.test(faixa), "profissional na faixa");
    confere(/Só leitura|só leitura/.test(faixa), "a faixa avisa que é só leitura do VittaMed");
    await page.screenshot({ path: path.join(FOTOS, "p2-conversa-familia.png") });

    // 📅 cartão de agendamento: chega preenchido com o retorno do Theo, vai pra caixa, a atendente envia
    await page.click("button:has-text('Cartão de agendamento')");
    await page.waitForSelector("[data-testid=previa-cartao]", { timeout: 10000 });
    const previa = await page.locator("[data-testid=previa-cartao]").innerText();
    confere(/^✅ Consulta confirmada/.test(previa) && /👶🏻 Paciente: Theo Exemplo/.test(previa) && /🕓 Horário: 10:30hs/.test(previa), "cartão preenchido com o retorno do VittaMed (Theo, 10:30)");
    confere(/Dra\. Helena Exemplo \(Neuropediatria\)/.test(previa) && /🏥 Nosso endereço, Clínica Vittalis Saúde:/.test(previa) && /Vittalis Saúde cuidando do que mais importa 🩵/.test(previa), "profissional com especialidade, endereço e fechamento verbatim");
    await page.click("button:has-text('Pré-agendado')");
    confere(/^📌 Consulta pré-agendada/.test(await page.locator("[data-testid=previa-cartao]").innerText()), "trocar pra pré-agendado muda o título na hora");
    await page.click("button:has-text('Confirmado')");
    await page.fill("input[placeholder='1.500,00']", "350");
    await page.selectOption("select", "Pix");
    confere(/💰 Investimento: R\$ 350,00 à vista/.test(await page.locator("[data-testid=previa-cartao]").innerText()), "investimento entra na prévia (R$ 350,00 à vista)");
    await page.screenshot({ path: path.join(FOTOS, "c1-folha-cartao.png") });
    await page.click("button:has-text('Pôr na caixa de escrever')");
    await page.waitForTimeout(300);
    const naCaixa = await page.inputValue("textarea");
    confere(/^✅ Consulta confirmada/.test(naCaixa) && (await page.locator("[data-testid=previa-cartao]").count()) === 0, "o cartão foi pra caixa de escrever e NADA saiu sozinho");
    await page.click("button[aria-label=Enviar]");
    await page.waitForSelector("text=📌 Serviço: Retorno de Neuropediatria", { timeout: 15000 });
    confere(true, "a atendente enviou e o cartão apareceu no balão");
    await page.screenshot({ path: path.join(FOTOS, "c2-cartao-enviado.png") });
    // 📍 endereço: nasce do mesmo bloco
    await page.click("button:has-text('Endereço')");
    confere(/^🏥 Nosso endereço, Clínica Vittalis Saúde:/.test(await page.inputValue("textarea")) && /instagram\.com\/vittalissaudeslz/.test(await page.inputValue("textarea")), "📍 Endereço escreve a mensagem do endereço na caixa");
    await page.fill("textarea", "");

    // a Juliana (…0003 = Davi): plano acabando + falta
    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    await page.fill("input[aria-label='Buscar paciente']", "davi");
    await page.click("a:has-text('Abrir conversa')");
    await page.waitForSelector("[data-testid=faixa-familia]", { timeout: 15000 });
    const f2 = await page.locator("[data-testid=faixa-familia]").innerText();
    confere(/sessão 8 de 10/.test(f2) && /acabando/.test(f2), "plano: sessão 8 de 10, acabando");
    confere(/1 falta/.test(f2), "falta recente na faixa");
    confere(/Amanhã às 15:00/.test(f2), "próxima sessão amanhã");
    await page.screenshot({ path: path.join(FOTOS, "p3-conversa-plano.png") });

    // conversa sem paciente: sem faixa
    await page.goto(`${BASE}/painel/conversas`, { waitUntil: "load" });
    await page.click("aside button:has-text('Patrícia Exemplo')");
    await page.waitForSelector("text=pediatra essa semana", { timeout: 15000 });
    await page.waitForTimeout(800);
    confere((await page.locator("[data-testid=faixa-familia]").count()) === 0, "conversa sem paciente não ganha faixa");
    await page.click("button:has-text('Cartão de agendamento')");
    await page.waitForSelector("[data-testid=previa-cartao]");
    confere(/📁 Cliente: Patrícia Exemplo/.test(await page.locator("[data-testid=previa-cartao]").innerText()) && (await page.locator("text=Falta preencher").count()) === 1, "sem paciente: cartão abre com o nome do cliente e avisa o que falta");
    await page.keyboard.press("Escape");
    await page.click("button[aria-label=Fechar]").catch(() => {});

    // Integracao no modo de teste
    await page.goto(`${BASE}/painel/integracao`, { waitUntil: "load" });
    confere(await page.locator("text=Modo de teste").first().isVisible(), "Integração diz Modo de teste");
    confere(await page.locator("text=Falta configurar").isVisible(), "lista o que falta configurar");
    confere(await page.locator("button:has-text('Sincronizar agora')").isDisabled(), "botão Sincronizar desligado sem a ponte");
    await page.screenshot({ path: path.join(FOTOS, "p4-integracao-demo.png"), fullPage: true });

    // tema escuro na lista
    await ctx.addCookies([{ name: "vc_tema", value: "dark", url: BASE }]);
    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=paciente]");
    await page.screenshot({ path: path.join(FOTOS, "p5-pacientes-escuro.png") });
    // celular
    const cel = await browser.newContext({ ...require("playwright").devices["iPhone 13"], locale: "pt-BR", timezoneId: "America/Fortaleza" });
    const pc = await cel.newPage();
    await entrar(pc);
    await pc.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    await pc.waitForSelector("[data-testid=paciente]");
    confere(await pc.locator("nav[aria-label=Telas] a:has-text('Pacientes')").isVisible(), "Pacientes na cápsula do celular");
    await pc.screenshot({ path: path.join(FOTOS, "p6-pacientes-celular.png") });
    await cel.close();
  } else {
    // B: ponte apontando pro mock
    await page.goto(`${BASE}/painel/integracao`, { waitUntil: "load" });
    confere(await page.locator("text=As duas variáveis estão preenchidas").isVisible(), "Integração vê as variáveis preenchidas");
    confere(await page.locator("text=Ligada e respondendo").isVisible(), "a ponte responde (status do mock)");
    await page.click("button:has-text('Sincronizar agora')");
    await page.waitForSelector("text=Sincronizado: 3 pacientes", { timeout: 30000 });
    confere(true, "Sincronizar agora trouxe 3 pacientes do VittaMed simulado");
    await page.waitForSelector("text=4 atendimentos", { timeout: 15000 });
    await page.screenshot({ path: path.join(FOTOS, "p7-integracao-ligada.png"), fullPage: true });
    const texto = await page.locator("main").innerText();
    confere(/2 pacientes com conversa aqui/.test(texto), "2 dos 3 pacientes casaram com conversa pelo telefone");

    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=paciente]");
    confere((await page.locator("[data-testid=paciente]").count()) === 3, "Pacientes lista os 3 do VittaMed");
    confere((await page.locator("a:has-text('Ficha ↗')").count()) === 3, "cada um com o link da ficha no VittaMed");
    confere((await page.locator("text=sem conversa").count()) >= 1, "o paciente sem telefone conhecido fica sem conversa");
    await page.click("button:has-text('Sem conversa aqui')");
    confere((await page.locator("[data-testid=paciente]").count()) === 1 && (await page.locator("text=Pedro Exemplo").isVisible()), "filtro Sem conversa aqui acha o Pedro");
    await page.screenshot({ path: path.join(FOTOS, "p8-pacientes-ligada.png"), fullPage: true });

    await page.click("button:has-text('Todos')");
    await page.fill("input[aria-label='Buscar paciente']", "laura");
    await page.click("a:has-text('Abrir conversa')");
    await page.waitForSelector("[data-testid=faixa-familia]", { timeout: 15000 });
    const f = await page.locator("[data-testid=faixa-familia]").innerText();
    confere(/Paciente: Laura Exemplo/.test(f) && /5 anos/.test(f), "faixa com a Laura do VittaMed (5 anos)");
    confere(/Hoje às 16:00/.test(f), "sessão de hoje na faixa");
    confere(/sessão 3 de 8/.test(f), "pacote 3 de 8");
    confere(/1 falta/.test(f), "falta de 7 dias atrás contada");
    confere((await page.locator("a:has-text('Ficha no VittaMed')").getAttribute("href")) === `${MOCK}/pacientes/502`, "link da ficha aponta pro VittaMed");
    await page.screenshot({ path: path.join(FOTOS, "p9-conversa-ligada.png") });
    const r = await (await fetch(`${MOCK}/__chamadas`)).json();
    confere(r.chamadas >= 5, `o servidor chamou o mock (${r.chamadas} chamadas), nunca o navegador`);
  }

  confere(pageErrors.length === 0, `console sem erro${pageErrors.length ? ": " + pageErrors.slice(0, 3).join(" | ") : ""}`);
  await browser.close();
  console.log(`\n${ok} ok · ${erros.length} erros`);
  if (erros.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
