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
    confere((await page.locator("a.vc-ico[title='Abrir conversa']").count()) === 3, "cada paciente tem o botão Abrir conversa (telefone casou)");
    await page.screenshot({ path: path.join(FOTOS, "p1-pacientes-demo.png"), fullPage: true });
    await page.click("button:has-text('Plano acabando')");
    confere((await page.locator("[data-testid=paciente]").count()) === 1, "filtro Plano acabando deixa 1");
    await page.fill("input[aria-label='Buscar paciente']", "theo");
    await page.click("button:has-text('Todos')");
    confere((await page.locator("[data-testid=paciente]").count()) === 1 && (await page.locator("text=Theo Exemplo").isVisible()), "busca por nome acha o Theo");

    // a faixa na conversa da Mariana (…0001 = Theo, retorno marcado)
    await page.fill("input[aria-label='Buscar paciente']", "theo");
    await page.click("a.vc-ico[title='Abrir conversa']");
    await page.waitForSelector("[data-testid=faixa-familia]", { timeout: 15000 });
    const faixa = await page.locator("[data-testid=faixa-familia]").innerText();
    confere(/Paciente: Theo Exemplo/.test(faixa), "faixa diz quem é o paciente");
    confere(/4 anos/.test(faixa), "idade calculada (4 anos)");
    confere(/Próximo:.*Retorno/.test(faixa), "próximo atendimento na faixa");
    confere(/Dra\. Helena Exemplo/.test(faixa), "profissional na faixa");
    confere(/Só leitura|só leitura/.test(faixa), "a faixa avisa que é só leitura do VittaMed");
    await page.screenshot({ path: path.join(FOTOS, "p2-conversa-familia.png") });

    // 📣 anúncio de origem com a arte (a Mariana veio do anúncio de exemplo)
    await page.waitForSelector("[data-testid=anuncio-destaque]", { timeout: 15000 });
    const adx = await page.locator("[data-testid=anuncio-destaque]").innerText();
    confere(/veio pelo anúncio que fala sobre/.test(adx) && /neuropediatra/.test(adx), "quadro do anúncio diz o assunto (neuropediatra) por regra fixa");
    confere(await page.locator("[data-testid=anuncio-arte]").isVisible() && (await page.locator("[data-testid=anuncio-arte]").evaluate((i) => i.naturalWidth)) > 50, "a ARTE do anúncio aparece (baixada no clique, servida por /api/midia)");
    confere(/Ele já sabe o que quer/.test(adx), "lembrete: não pergunte o que ele procura");
    await page.click("[data-testid=comecar-anuncio]");
    confere(/Que bom que você chegou pelo nosso anúncio sobre neuropediatra/.test(await page.inputValue("textarea")), "✍️ Começar pelo anúncio escreve a abertura na caixa (nada enviado)");
    await page.fill("textarea", "");
    await page.screenshot({ path: path.join(FOTOS, "a1-anuncio-destaque.png") });
    await page.click("button:has-text('Ver anúncio')");
    await page.waitForSelector("[role=dialog][aria-label='Anúncio completo']");
    confere(await page.locator("[role=dialog][aria-label='Anúncio completo'] img").isVisible(), "janela do anúncio completo com a arte grande");
    await page.screenshot({ path: path.join(FOTOS, "a2-anuncio-completo.png") });
    await page.keyboard.press("Escape");
    await page.waitForSelector("[role=dialog][aria-label='Anúncio completo']", { state: "detached", timeout: 5000 });
    confere(true, "Esc fecha a janela do anúncio");
    await page.click("button[aria-label='Recolher o anúncio']");
    confere(await page.locator("[data-testid=anuncio-min]").isVisible(), "⊟ Recolher vira uma linha");
    await page.reload({ waitUntil: "load" });
    await page.waitForSelector("[data-testid=anuncio-min]", { timeout: 15000 });
    confere(true, "o recolhido fica lembrado por conversa");
    await page.click("[data-testid=anuncio-min]");
    await page.waitForSelector("[data-testid=anuncio-destaque]");
    confere(await page.locator("aside button:has-text('📣')").count() >= 1 || (await page.locator("aside :text('📣')").count()) >= 1, "📣 na linha da lista de quem veio de anúncio");

    // 🧭 etapa do funil (16/12, jeito do VittaHub): um toque muda, a dica acompanha e a lista mostra
    await page.waitForSelector("[data-testid=etapas]");
    confere(/Contato/.test(await page.locator(".vc-etapa[aria-checked=true]").innerText()), "conversa nasce na etapa Contato");
    await page.click(".vc-etapa:has-text('Proposta')");
    await page.waitForFunction(() => /Proposta/.test(document.querySelector(".vc-etapa[aria-checked=true]")?.textContent || ""), null, { timeout: 8000 });
    confere(/duas opções de horário/.test(await page.locator(".vc-etapa-dica").innerText()), "etapa Proposta com a dica de como avançar");
    confere(await page.locator(".vc-etapa[data-estado=feita]").count() === 2, "etapas anteriores ficam marcadas como feitas");
    await page.waitForFunction(() => [...document.querySelectorAll("aside .vc-tag")].some((t) => t.textContent === "Proposta"), null, { timeout: 8000 });
    confere(true, "a etapa aparece na linha da lista");
    await page.screenshot({ path: path.join(FOTOS, "a0-etapas.png") });
    // 🎯 igual ao VittaHub: fileira Pra fechar (escreve na caixa, nada sai) e a 3ª aba Clientes em Potencial
    await page.click("[data-testid=pra-fechar] button[aria-label='Oferecer plano']");
    confere(/Plano Terapêutico|acompanhamento contínuo/.test(await page.inputValue("textarea")), "🎯 Pra fechar: Plano escreve o convite na caixa (nada enviado)");
    await page.fill("textarea", "");
    await page.click("[data-testid=aba-potencial]");
    await page.waitForSelector("[data-testid=lista-potencial]", { timeout: 15000 });
    confere(await page.locator("[data-testid=lista-potencial] .vc-linha").count() >= 1, "3ª aba Clientes em Potencial mostra a lista dentro das conversas");
    await page.click("[data-testid=aba-leads]");
    await page.waitForSelector("[data-testid=lista-potencial]", { state: "detached" });
    confere(true, "volta pra Central de Leads");

    // 📅 cartão de agendamento: chega preenchido com o retorno do Theo, vai pra caixa, a atendente envia
    await page.click("button[aria-label='Cartão de agendamento']");
    await page.waitForSelector("[data-testid=previa-cartao]", { timeout: 10000 });
    const previa = await page.locator("[data-testid=previa-cartao]").innerText();
    confere(/^✅ Consulta confirmada/.test(previa) && /👶🏻 Paciente: Theo Exemplo/.test(previa) && /🕓 Horário: 10:30hs/.test(previa), "cartão preenchido com o retorno do VittaMed (Theo, 10:30)");
    confere(/Dra\. Helena Exemplo \(Neuropediatria\)/.test(previa) && /🏥 Nosso endereço, Clínica Vittalis Saúde:/.test(previa) && /Vittalis Saúde cuidando do que mais importa 🩵/.test(previa), "profissional com especialidade, endereço e fechamento verbatim");
    await page.click("button:has-text('Pré-agendado')");
    confere(/^📌 Consulta pré-agendada/.test(await page.locator("[data-testid=previa-cartao]").innerText()), "trocar pra pré-agendado muda o título na hora");
    await page.click("button:has-text('Confirmado')");
    await page.locator("[data-testid=cartao-com-pagamento]").click();
    await page.fill("input[placeholder='0,00']", "35000");
    await page.locator("[data-testid=cartao-forma] button:has-text('Pix')").click();
    confere(/💰 Investimento: R\$ 350,00 à vista/.test(await page.locator("[data-testid=previa-cartao]").innerText()), "investimento entra na prévia (R$ 350,00 à vista)");
    await page.screenshot({ path: path.join(FOTOS, "c1-folha-cartao.png") });
    await page.click("button:has-text('Usar o cartão')");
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
    await page.click("a.vc-ico[title='Abrir conversa']");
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
    await page.click("button[aria-label='Cartão de agendamento']");
    await page.waitForSelector("[data-testid=previa-cartao]");
    confere(/📁 Cliente: Patrícia Exemplo/.test(await page.locator("[data-testid=previa-cartao]").innerText()) && (await page.locator("text=Falta preencher").count()) === 1, "sem paciente: cartão abre com o nome do cliente e avisa o que falta");
    await page.keyboard.press("Escape");
    await page.click("button[aria-label=Fechar]").catch(() => {});

    // 📊 Anúncios vs Leads (gestão): uma linha por anúncio, só contagens
    await page.goto(`${BASE}/painel/anuncios`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=anuncio-linha]", { timeout: 15000 });
    const lin = await page.locator("[data-testid=anuncio-linha]").first().innerText();
    confere(/Neuropediatra em São Luís/.test(lin) && /neuropediatra/.test(lin) && /clientes/.test(lin), "relatório lista o anúncio com o assunto e as contagens");
    confere(!/5598/.test(await page.locator("main").innerText()), "sem telefone no relatório");
    await page.screenshot({ path: path.join(FOTOS, "a3-anuncios-leads.png"), fullPage: true });

    // Integracao no modo de teste
    await page.goto(`${BASE}/painel/integracao`, { waitUntil: "load" });
    confere(await page.locator("text=Modo de teste").first().isVisible(), "Integração diz Modo de teste");
    confere(await page.locator("text=Falta configurar").isVisible(), "lista o que falta configurar");
    confere(await page.locator("button:has-text('Sincronizar agora')").isDisabled(), "botão Sincronizar desligado sem a ponte");
    await page.screenshot({ path: path.join(FOTOS, "p4-integracao-demo.png"), fullPage: true });

    // 🎯 Clientes em Potencial: regra fixa, numeros que filtram, frase pronta na caixa, tirar/voltar
    await page.goto(`${BASE}/painel/potenciais`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=potencial]", { timeout: 15000 });
    const nPot = await page.locator("[data-testid=potencial]").count();
    const nFech = Number(await page.locator("[data-testid=ladrilho-fechados] span").first().innerText());
    confere(nPot >= 3 && nFech === 2, `lista os potenciais (${nPot}) e separa quem já tem plano ativo (${nFech} = 2: Davi e Alice)`);
    confere(await page.locator("[data-testid=potencial]:has-text('Patrícia Exemplo') :text('ninguém respondeu')").first().isVisible(), "Patrícia (ninguém respondeu) no topo com 🆘");
    confere(await page.locator("[data-testid=potencial]:has-text('Mariana Exemplo') :text('Retorno')").first().isVisible(), "Mariana mostra o retorno marcado no VittaMed");
    await page.screenshot({ path: path.join(FOTOS, "t1-potenciais.png"), fullPage: true });
    await page.click("[data-testid=ladrilho-semResposta]");
    confere((await page.locator("[data-testid=potencial]").count()) === Number(await page.locator("[data-testid=ladrilho-semResposta] span").first().innerText()), "o ladrilho 🆘 filtra a lista");
    await page.click("[data-testid=ladrilho-semResposta]");
    const cartaoPat = page.locator("[data-testid=potencial]:has-text('Patrícia Exemplo')");
    await cartaoPat.locator("[data-testid=responder-icone], button:has-text('Responder')").first().click();
    await page.waitForSelector("textarea", { timeout: 15000 });
    await page.waitForFunction(() => /Vittalis Saúde/.test(document.querySelector("textarea")?.value || ""), null, { timeout: 10000 });
    confere(/Olá, Patrícia! Aqui é da Vittalis Saúde/.test(await page.inputValue("textarea")), "Abrir com a frase deixa a frase na caixa (nada enviado)");
    await page.goto(`${BASE}/painel/potenciais`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=potencial]");
    const antes = await page.locator("[data-testid=potencial]").count();
    await page.locator("[data-testid=potencial]").last().locator("button[aria-label='Mais ações']").click();
    await page.locator("[role=menuitem]:has-text('Não é potencial')").click();
    await page.waitForFunction((n) => document.querySelectorAll("[data-testid=potencial]").length === n - 1, antes, { timeout: 10000 });
    confere(true, "🚫 Não é potencial tira da lista");
    await page.click("button:has-text('Tirados')");
    await page.locator("button:has-text('Voltar pra lista')").first().click();
    await page.waitForFunction((n) => document.querySelector("[data-testid=ladrilho-todos] span")?.textContent === String(n), antes, { timeout: 10000 });
    confere(true, "↩ Voltar pra lista devolve");
    confere(await page.locator("nav[aria-label=Telas], aside").locator("text=Clientes em Potencial").first().isVisible(), "item no menu");

    // 🔔 som de mensagem nova (WebAudio) e o balão com a entrada do iOS
    await page.goto(`${BASE}/painel/conversas`, { waitUntil: "load" });
    await page.waitForSelector("aside button:has-text('Patrícia Exemplo')");
    confere(await page.locator("button[aria-label='Som de mensagem ligado']").isVisible(), "sininho ligado por padrão no topo da lista");
    // o 🔔 abre o seletor: Suave (padrão), Cristal, Gota, Sem som
    await page.click("button[aria-label='Som de mensagem ligado']");
    await page.waitForSelector("[data-testid=menu-som]");
    confere((await page.locator("[data-testid=menu-som] [role=menuitemradio]").count()) === 4 && (await page.locator("[data-testid=menu-som] [role=menuitemradio][aria-checked=true]").innerText()).includes("Suave"), "o seletor do som mostra os 3 toques + Sem som, com Suave marcado");
    await page.click("[data-testid=menu-som] button:has-text('Gota')");
    confere((await page.evaluate(() => localStorage.getItem("vc_som_tom"))) === "gota", "escolheu Gota: fica guardado no aparelho");
    await page.click("[data-testid=menu-som] button:has-text('Sem som')");
    confere(await page.locator("button[aria-label='Som de mensagem desligado']").isVisible() && (await page.evaluate(() => localStorage.getItem("vc_som"))) === "0", "Sem som desliga e lembra no aparelho");
    await page.click("button[aria-label='Som de mensagem desligado']");
    await page.click("[data-testid=menu-som] button:has-text('Suave')");
    confere((await page.evaluate(() => localStorage.getItem("vc_som"))) === "1", "escolher um toque liga de novo");
    await page.keyboard.press("Escape");
    if (await page.locator("[data-testid=menu-som]").count()) await page.click("button[aria-label='Fechar']");
    // 📐 a lista se alarga arrastando a alça; o rótulo das abas some quando ela fica estreita
    const alca = page.locator("[data-testid=alca-lista]");
    const cx = await alca.boundingBox();
    await page.mouse.move(cx.x + 3, cx.y + 200);
    await page.mouse.down();
    await page.mouse.move(cx.x + 150, cx.y + 200, { steps: 6 });
    await page.mouse.up();
    const larga = (await page.locator("aside.vc-lista").boundingBox()).width;
    confere(larga > 500 && (await page.evaluate(() => localStorage.getItem("vc_lista_w"))) === String(Math.round(larga)), `arrastou a alça: a lista ficou com ${Math.round(larga)} px, lembrado no aparelho`);
    confere((await page.locator("aside.vc-lista .vc-aba-rotulo").first().isVisible()), "com a lista larga, as abas mostram o nome inteiro");
    await page.mouse.move(cx.x + 150, cx.y + 200);
    await page.mouse.down();
    await page.mouse.move(cx.x - 80, cx.y + 200, { steps: 6 });
    await page.mouse.up();
    confere(!(await page.locator("aside.vc-lista .vc-aba-rotulo").first().isVisible()) && (await page.locator("aside.vc-lista .vc-aba-curto").first().isVisible()), "lista estreita: as abas mostram o nome curto (Leads, Carteira), nada cortado");
    await alca.dblclick();
    confere(Math.abs((await page.locator("aside.vc-lista").boundingBox()).width - 460) < 4, "toque duplo na alça volta à largura padrão");
    confere((await page.locator("aside img[alt='Vittalis Saúde']").count()) === 0 && (await page.locator("[data-testid=marca]").count()) >= 1, "menu com uma marca só (o diamante + VittaConsult)");
    await page.evaluate(() => { window.__tocou = 0; const AC = window.AudioContext; const orig = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__tocou++; return orig.call(this); }; });
    await page.click("aside button:has-text('Patrícia Exemplo')");
    await page.waitForSelector("textarea");
    await page.fill("textarea", "Tem horário na sexta?");
    await page.click("button[aria-label=Enviar]");
    await page.waitForSelector("text=Pode sim", { timeout: 20000 }).catch(() => page.waitForSelector("text=Sim, pode ser", { timeout: 20000 })).catch(() => {});
    const tocou = await page.evaluate(() => window.__tocou);
    confere(tocou >= 3, `o sininho tocou na resposta do cliente (${tocou} osciladores)`);
    confere((await page.locator(".vc-balao-entra").count()) > 0, "os balões entram com a animação");

    // 🔎 Auditoria rica (só direção): o dia da pessoa, passo a passo, com a mídia que abriu
    await page.goto(`${BASE}/painel/auditoria`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=auditoria-pessoa]", { timeout: 15000 });
    await page.locator("[data-testid=auditoria-pessoa]", { hasText: "Miécio" }).first().click();
    await page.waitForSelector("[data-testid=auditoria-dia]", { timeout: 15000 });
    const aud = await page.locator("[data-testid=auditoria-dia]").innerText();
    confere(/conversas abertas/i.test(aud) && /abriu a conversa de Mariana Exemplo \(VC-0001\)/.test(aud), "passos com quem, hora e a conversa (cliente e código)");
    confere(/enviou o cartão de agendamento/.test(aud) && /enviou um texto/.test(aud), "o que fez: cartão enviado e texto enviado");
    confere(/abriu a arte de um anúncio/.test(aud), "o que viu: a arte do anúncio");
    confere(/📱 /.test(aud) && /(internet da clínica|fora da clínica)/.test(aud), "aparelho e internet em cada passo");
    confere(/💼 na carteira dela|📥 lead da fila|👑 gestão/.test(aud), "a ligação da pessoa com a conversa");
    await page.locator("button:has-text('ver o que abriu')").first().click();
    await page.waitForSelector("[data-testid=midia-vista] img", { timeout: 10000 });
    confere((await page.locator("[data-testid=midia-vista] img").evaluate((i) => i.naturalWidth)) > 50, "a própria imagem que a pessoa abriu aparece na Auditoria");
    await page.click("button:has-text('Só o que viu')");
    confere((await page.locator("[data-testid=passo-fez]").count()) === 0 && (await page.locator("[data-testid=passo-viu]").count()) > 0, "filtro Só o que viu");
    await page.screenshot({ path: path.join(FOTOS, "u1-auditoria.png"), fullPage: true });
    await page.click("button[aria-label='Dia anterior']");
    await page.waitForFunction(() => /sem atividade neste dia/.test(document.body.innerText), null, { timeout: 15000 });
    confere(true, "‹ dia anterior: sem atividade");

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
    const r403 = await pc.request.get(`${BASE}/api/auditoria`);
    confere(r403.status() === 200, "a direção lê a auditoria pela API");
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
    // 👥 a equipe do VittaMed (sem profissionais) virou acesso aqui na sincronizacao
    confere(/3 pessoas do VittaMed|4 pessoas do VittaMed/.test(texto) && /acessos novos/.test(texto), "Integração mostra a equipe trazida na sincronização");
    await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
    const eq = await page.locator("main").innerText();
    confere(/Jesseca Teste/.test(eq) && /Carla Coordenação Teste/.test(eq) && !/Antiga Teste/.test(eq) && !/Medico Teste/.test(eq), "Equipe: recepção e coordenação entraram; a inativa e o médico não");
    confere((await page.locator("text=do VittaMed").count()) >= 2, "cada uma com o selo 🩺 do VittaMed");
    confere(/Supervisão do setor/.test(await page.locator("[data-testid=pessoa]:has-text('Carla Coordenação Teste') select").evaluate((e) => e.options[e.selectedIndex].text)), "coordenação de lá virou Supervisão aqui");
    confere((await page.locator("[data-testid=pessoa]:has-text('Jesseca Teste') [data-testid^=email-vittamed-]").inputValue()).replace(/\D/g, "") === "98765432100", "a conta nova já veio com o CPF ligado");
    await page.click("[data-testid=trazer-equipe]");
    await page.waitForTimeout(2500);
    confere(/Equipe em dia/.test(await page.locator("body").innerText()) || (await page.locator("[data-testid=trazer-equipe]").isEnabled()), "trazer de novo não duplica ninguém");
    confere((await page.locator("main").locator("text=Jesseca Teste").count()) === 1, "a Jesseca segue uma só");

    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    await page.waitForSelector("[data-testid=paciente]");
    confere((await page.locator("[data-testid=paciente]").count()) === 3, "Pacientes lista os 3 do VittaMed");
    confere((await page.locator("[data-testid=ficha]").count()) === 3, "cada um com o link da ficha no VittaMed");
    confere((await page.locator("text=sem conversa").count()) >= 1, "o paciente sem telefone conhecido fica sem conversa");
    await page.click("button:has-text('Sem conversa aqui')");
    confere((await page.locator("[data-testid=paciente]").count()) === 1 && (await page.locator("text=Pedro Exemplo").isVisible()), "filtro Sem conversa aqui acha o Pedro");
    await page.screenshot({ path: path.join(FOTOS, "p8-pacientes-ligada.png"), fullPage: true });

    await page.click("button:has-text('Todos')");
    await page.fill("input[aria-label='Buscar paciente']", "laura");
    await page.click("a.vc-ico[title='Abrir conversa']");
    await page.waitForSelector("[data-testid=faixa-familia]", { timeout: 15000 });
    const f = await page.locator("[data-testid=faixa-familia]").innerText();
    confere(/Paciente: Laura Exemplo/.test(f) && /5 anos/.test(f), "faixa com a Laura do VittaMed (5 anos)");
    confere(/Hoje às \d\d:\d\d/.test(f), "sessão de hoje na faixa");
    confere(/sessão 3 de 8/.test(f), "pacote 3 de 8");
    confere(/1 falta/.test(f), "falta de 7 dias atrás contada");
    confere(/^\/api\/ficha\//.test(await page.locator("a:has-text('Ficha no VittaMed')").getAttribute("href")), "link da ficha passa pela entrada logada (/api/ficha)");
    await page.screenshot({ path: path.join(FOTOS, "p9-conversa-ligada.png") });
    // 🔐 Ficha no VittaMed: abre numa aba nova JA LOGADA (bilhete pedido pelo servidor, com o e-mail de quem esta logado)
    const [aba] = await Promise.all([ctx.waitForEvent("page"), page.click("a:has-text('Ficha no VittaMed')")]);
    await aba.waitForLoadState("load");
    confere((await aba.locator("#ficha").count()) === 1 && /pacientes\/502/.test(await aba.locator("#ficha").innerText()), "Ficha no VittaMed abre já logada, direto na ficha do paciente");
    const bil = await (await fetch(`${MOCK}/__chamadas`)).json();
    confere(bil.bilhetes.length === 1 && ["miecio@vittalissaude.com.br", "12345678909"].includes(bil.bilhetes[0].email) && bil.bilhetes[0].destino === "/pacientes/502", "o bilhete foi pedido pelo servidor com o login da direção (o CPF ligado na sincronização, senão o e-mail)");
    await aba.close();
    // 🩺 E-mail no VittaMed (16/12): a conta de la pode ter OUTRO e-mail; a direcao liga as duas em Equipe
    await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
    const campoEmail = page.locator("[data-testid=pessoa]:has-text('você') [data-testid^=email-vittamed-]");
    await campoEmail.fill("123.456.789-09"); // CPF FICTÍCIO, como se digita; guardado só com os dígitos
    await campoEmail.blur();
    await page.waitForTimeout(1200);
    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    const [aba2] = await Promise.all([ctx.waitForEvent("page"), page.locator("[data-testid=ficha]").first().click()]);
    await aba2.waitForLoadState("load");
    const bil2 = await (await fetch(`${MOCK}/__chamadas`)).json();
    confere((await aba2.locator("#ficha").count()) === 1 && bil2.bilhetes.at(-1).email === "12345678909", "com o CPF em 'Login no VittaMed', o bilhete vai pelo CPF (só dígitos), como na tela de entrada de lá");
    await aba2.close();
    // sem conta la com esse e-mail: a tela do MOTIVO no endereco publico, nunca o login mudo
    await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
    await campoEmail.fill("semconta@exemplo.com.br");
    await campoEmail.blur();
    await page.waitForTimeout(1200);
    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    const [aba3] = await Promise.all([ctx.waitForEvent("page"), page.locator("[data-testid=ficha]").first().click()]);
    await aba3.waitForLoadState("load");
    confere(/\/painel\/ficha\?m=/.test(aba3.url()) && !/0\.0\.0\.0/.test(aba3.url()) && (await aba3.locator("[data-testid=ficha-erro]").count()) === 1 && /Login no VittaMed/.test(await aba3.locator("[data-testid=ficha-erro]").innerText()), "sem conta lá: a tela do motivo (no endereço público) explica os dois jeitos de acertar");
    await aba3.close();
    await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
    await campoEmail.fill("");
    await campoEmail.blur();
    await page.waitForTimeout(1200);
    await page.goto(`${BASE}/painel/pacientes`, { waitUntil: "load" });
    const [aba4] = await Promise.all([ctx.waitForEvent("page"), page.locator("[data-testid=ficha]").first().click()]);
    await aba4.waitForLoadState("load");
    await aba4.close();
    await page.goto(`${BASE}/painel/integracao`, { waitUntil: "load" });
    confere(/entrou logado ✅/.test(await page.locator("[data-testid=ficha-ultima]").innerText()), "Integração mostra a última entrada logada");
    // 🔑 Entrar pelo CPF com a MESMA senha do VittaMed (conferida la pela ponte); a direcao de la casa com a MASTER daqui
    await page.click("button[aria-label='Sair']");
    await page.waitForURL(/\/login/, { timeout: 20000 });
    await page.fill("#email", "123.456.789-09");
    confere(/senha do VittaMed/.test(await page.locator("main").innerText()) && (await page.inputValue("#email")) === "123.456.789-09", "a entrada pede o CPF e a senha do VittaMed (CPF com máscara)");
    await page.fill("#senha", "senha-errada");
    await page.click("button[type=submit]");
    await page.waitForTimeout(2500);
    confere(/senha não confere/.test(await page.locator("form").innerText()), "CPF certo e senha errada: a tela diz que foi a senha");
    await page.fill("#email", "111.222.333-44");
    await page.fill("#senha", "qualquer-coisa");
    await page.click("button[type=submit]");
    await page.waitForTimeout(2500);
    confere(/não achou conta com esse CPF/.test(await page.locator("form").innerText()), "CPF que não existe lá: a tela diz que foi a conta");
    await page.fill("#email", "123.456.789-09");
    await page.fill("#senha", "Senha-Vittamed-Ficticia-1");
    await page.click("button[type=submit]");
    await page.waitForURL(/\/painel\/conversas/, { timeout: 20000 });
    confere(/\/painel\/conversas/.test(page.url()), "CPF + senha do VittaMed: entrou direto nas Conversas");
    await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
    confere((await page.locator("[data-testid=pessoa]:has-text('você') [data-testid^=email-vittamed-]").inputValue()).replace(/\D/g, "") === "12345678909", "a conta MASTER daqui ficou ligada ao CPF sozinha");
    await page.click("button[aria-label='Sair']");
    await page.waitForURL(/\/login/, { timeout: 20000 });
    await page.fill("#email", "987.654.321-00");
    await page.fill("#senha", "Senha-Vittamed-Ficticia-2");
    await page.click("button[type=submit]");
    await page.waitForURL(/\/painel\/conversas/, { timeout: 20000 });
    confere(/\/painel\/conversas/.test(page.url()) && /Jesseca/.test(await page.locator("body").innerText()), "a recepcionista importada entra com o CPF e a senha do VittaMed");
    await page.click("button[aria-label='Sair']");
    await page.waitForURL(/\/login/, { timeout: 20000 });
    await page.fill("#email", "555.666.777-88");
    await page.fill("#senha", "Senha-Vittamed-Ficticia-4");
    await page.click("button[type=submit]");
    await page.waitForTimeout(2500);
    confere(/acesso aqui ainda não existe/.test(await page.locator("form").innerText()), "profissional de saúde do VittaMed (não importado) não entra: explica que a direção cria em Equipe");
    await page.fill("#email", "miecio");
    await page.fill("#senha", SENHA_NOVA);
    await page.click("button[type=submit]");
    await page.waitForURL(/\/painel/, { timeout: 20000 });
    await page.goto(`${BASE}/painel/integracao`, { waitUntil: "load" });
    confere(/não deu/.test(await page.locator("[data-testid=login-ultimo]").innerText()), "Integração mostra a última entrada pelo CPF que não deu, com o motivo");
    // 🔑 Definir senha: a direcao grava a propria senha digitando na tela
    await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
    await page.locator("[data-testid=pessoa]:has-text('você') [data-testid^=definir-senha-]").click();
    await page.locator("[data-testid=pessoa]:has-text('você') [data-testid^=senha-nova-]").fill("Outra-Senha-Teste-9");
    await page.click("button:has-text('Gravar')");
    await page.waitForTimeout(1500);
    await page.click("button[aria-label='Sair']");
    await page.waitForURL(/\/login/, { timeout: 20000 });
    await page.fill("#email", "miecio");
    await page.fill("#senha", "Outra-Senha-Teste-9");
    await page.click("button[type=submit]");
    await page.waitForURL(/\/painel/, { timeout: 20000 });
    confere(/\/painel/.test(page.url()), "a senha definida pela direção na Equipe já entra pelo e-mail");
    await page.goto(`${BASE}/painel/integracao`, { waitUntil: "load" });
    const r = await (await fetch(`${MOCK}/__chamadas`)).json();
    confere(r.chamadas >= 6, `o servidor chamou o mock (${r.chamadas} chamadas), nunca o navegador`);
  }

  confere(pageErrors.length === 0, `console sem erro${pageErrors.length ? ": " + pageErrors.slice(0, 3).join(" | ") : ""}`);
  await browser.close();
  console.log(`\n${ok} ok · ${erros.length} erros`);
  if (erros.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
