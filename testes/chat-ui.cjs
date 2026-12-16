/*
 * Teste de tela do VittaConsult num Chromium de verdade (Playwright).
 *
 * Como rodar (banco NOVO, modo de teste ligado):
 *   source /tmp/.../env.sh && node node_modules/next/dist/bin/next start -p 3077 &
 *   BASE=http://localhost:3077 FOTOS=/tmp/fotos node testes/chat-ui.cjs
 *
 * O que confere: login sem nada preenchido, troca de senha obrigatoria, a
 * lista de leads do modo de teste, abrir conversa, assumir, mandar texto,
 * receber a resposta do cliente simulado em tempo real, gravar e mandar
 * audio (microfone falso do Chromium), anexar PDF, nota interna, tema
 * escuro, celular, e o console sem erro.
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE || "http://localhost:3077";
const FOTOS = process.env.FOTOS || path.join(__dirname, "fotos");
fs.mkdirSync(FOTOS, { recursive: true });
const SENHA_NOVA = "Teste-Vitta-2026!";
let ok = 0;
const erros = [];
function confere(cond, msg) {
  if (cond) {
    ok++;
    console.log(`  ✓ ${msg}`);
  } else {
    erros.push(msg);
    console.log(`  ✗ ${msg}`);
  }
}

(async () => {
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 1380, height: 860 }, deviceScaleFactor: 1, permissions: ["microphone"], timezoneId: "America/Fortaleza", locale: "pt-BR" });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && pageErrors.push(m.text()));

  // 1. login
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  confere((await page.inputValue("#email")) === "" && (await page.inputValue("#senha")) === "", "login abre sem nada preenchido");
  await page.screenshot({ path: path.join(FOTOS, "01-login.png") });
  await page.fill("#email", "miecio");
  await page.fill("#senha", "vittalis123");
  await page.click("button[type=submit]");
  await page.waitForURL(/trocar-senha/, { timeout: 20000 });
  confere(true, "senha provisória manda criar a própria");
  await page.screenshot({ path: path.join(FOTOS, "02-trocar-senha.png") });
  await page.fill("#atual", "vittalis123");
  await page.fill("#nova", SENHA_NOVA);
  await page.fill("#confirma", SENHA_NOVA);
  await page.click("button[type=submit]");
  await page.waitForURL(/painel\/conversas/, { timeout: 20000 });

  // 2. lista de leads
  await page.waitForSelector("text=Mariana Exemplo", { timeout: 15000 });
  const linhas = await page.locator("aside button:has(span.rounded-full)").count();
  confere(linhas >= 5, `fila de leads com ${linhas} conversas de exemplo`);
  confere(await page.locator("text=Modo de teste").isVisible(), "aviso do modo de teste à vista");
  await page.screenshot({ path: path.join(FOTOS, "03-lista.png") });

  // 3. abrir e assumir
  await page.click("text=Mariana Exemplo");
  await page.waitForSelector("text=Veio por um anúncio", { timeout: 15000 });
  confere(true, "conversa abre com a faixa do anúncio de origem");
  confere(await page.locator("button:has-text('Assumir')").isVisible(), "lead sem dona mostra Assumir");
  await page.click("button:has-text('Assumir')");
  await page.waitForSelector("text=assumiu o atendimento", { timeout: 10000 });
  confere(true, "assumir vira nota do sistema na conversa");

  // 4. texto + resposta simulada ao vivo
  const caixa = page.locator("textarea");
  await caixa.fill("Olá, Mariana! A consulta com neuropediatra é R$ 450. Posso ver um horário?");
  await caixa.press("Enter");
  await page.waitForSelector("text=Posso ver um horário?", { timeout: 10000 });
  confere(true, "texto enviado aparece no balão");
  await page.waitForFunction(() => document.querySelectorAll('[aria-label="Lida"]').length >= 1, null, { timeout: 15000 });
  confere(true, "status virou ✓✓ lida (tempo real)");
  await page.waitForSelector("text=Pode ser na quinta", { timeout: 20000 }).catch(() => null);
  const respondeu = (await page.locator("text=/Pode sim|Sim, pode ser|Acho que sim|Pode ser na quinta|Perfeito, obrigada|Entendi\\. Vocês/").count()) > 0;
  confere(respondeu, "cliente simulado respondeu e a resposta chegou ao vivo");
  await page.screenshot({ path: path.join(FOTOS, "04-conversa.png") });

  // 5. audio gravado
  await page.click('button[aria-label="Gravar áudio"]');
  await page.waitForSelector("text=Gravando", { timeout: 10000 });
  await page.waitForTimeout(2500);
  await page.click('button[aria-label="Parar e ouvir"]');
  await page.waitForSelector('button[aria-label="Enviar áudio"]:not([disabled])', { timeout: 10000 });
  confere(true, "gravou e parou pra ouvir antes de enviar");
  await page.screenshot({ path: path.join(FOTOS, "05-audio-revisao.png") });
  await page.click('button[aria-label="Enviar áudio"]');
  await page.waitForFunction(() => document.querySelectorAll("audio").length >= 1, null, { timeout: 30000 });
  confere(true, "áudio enviado virou balão com tocador");
  await page.waitForFunction(() => document.querySelectorAll("audio").length >= 2, null, { timeout: 30000 }).catch(() => null);
  confere((await page.locator("audio").count()) >= 2, "cliente simulado devolveu um áudio");

  // 6. PDF anexado
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
  await page.setInputFiles('input[type=file]', { name: "tabela-de-precos.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForSelector("text=tabela-de-precos.pdf", { timeout: 20000 });
  confere(true, "PDF anexado aparece como documento");

  // 7. nota interna
  await page.click('button[title*="Nota interna"]');
  await caixa.fill("Mãe quer horário de manhã, ligar amanhã");
  await caixa.press("Enter");
  await page.waitForSelector("text=só a equipe vê", { timeout: 10000 });
  confere(true, "nota interna amarela, só a equipe vê");
  await page.click('button[title*="Voltar a escrever"]');
  await page.screenshot({ path: path.join(FOTOS, "06-conversa-completa.png") });

  // 8. minha carteira
  await page.click("button:has-text('Minha carteira')");
  await page.waitForSelector("aside button:has-text('Mariana Exemplo')", { timeout: 10000 });
  await page.waitForTimeout(500);
  confere((await page.locator("aside button:has-text('Mariana Exemplo')").count()) === 1 && (await page.locator("aside button:has-text('Carlos Exemplo')").count()) === 0, "a conversa assumida está na Minha carteira (e só ela)");

  // 9. escuro
  await ctx.addCookies([{ name: "vc_tema", value: "dark", url: BASE }]);
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("text=Mariana Exemplo", { timeout: 15000 });
  const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  confere(fundo === "rgb(0, 0, 0)", `tema escuro aplicado (fundo ${fundo})`);
  await page.screenshot({ path: path.join(FOTOS, "07-escuro.png") });
  await ctx.addCookies([{ name: "vc_tema", value: "light", url: BASE }]);

  // 10. equipe e conexao
  await page.goto(`${BASE}/painel/equipe`, { waitUntil: "load" });
  await page.waitForSelector("text=Adicionar alguém", { timeout: 15000 });
  await page.click("text=Adicionar alguém");
  await page.fill('input[name=nome]', "Danielle Exemplo");
  await page.fill('input[name=email]', "danielle.teste");
  await page.selectOption('select[name=papel]', "SUPERVISAO");
  await page.click("button:has-text('Criar o acesso')");
  await page.waitForSelector("code", { timeout: 15000 });
  const prov = await page.locator("code").first().innerText();
  confere(/^[A-Z][a-z]+-[A-Z][a-z]+-\d{3}$/.test(prov), `senha provisória gerada no formato esperado (${prov.replace(/./g, "•")})`);
  await page.screenshot({ path: path.join(FOTOS, "08-equipe.png") });
  await page.goto(`${BASE}/painel/conexao`, { waitUntil: "load" });
  await page.waitForSelector("text=Modo de teste", { timeout: 15000 });
  confere(true, "tela do WhatsApp mostra o modo de teste e o que falta");
  await page.screenshot({ path: path.join(FOTOS, "09-conexao.png") });

  // 11. a supervisora entra com a provisoria e ve o lead
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Fortaleza", locale: "pt-BR" });
  const cel = await ctx2.newPage();
  cel.on("pageerror", (e) => pageErrors.push("cel: " + String(e)));
  await cel.goto(`${BASE}/login`, { waitUntil: "load" });
  await cel.fill("#email", "danielle.teste");
  await cel.fill("#senha", prov);
  await cel.click("button[type=submit]");
  await cel.waitForURL(/trocar-senha/, { timeout: 20000 });
  await cel.fill("#atual", prov);
  await cel.fill("#nova", SENHA_NOVA);
  await cel.fill("#confirma", SENHA_NOVA);
  await cel.click("button[type=submit]");
  await cel.waitForURL(/painel\/conversas/, { timeout: 20000 });
  await cel.waitForSelector("text=Carlos Exemplo", { timeout: 15000 });
  confere(true, "supervisora entra pelo celular e vê a fila");
  const aud = await cel.request.get(`${BASE}/api/auditoria`);
  confere(aud.status() === 403, "a supervisora NÃO lê a auditoria (403)");
  await cel.screenshot({ path: path.join(FOTOS, "10-celular-lista.png") });
  await cel.click("text=Carlos Exemplo");
  await cel.waitForSelector("textarea", { timeout: 15000 });
  const caixaVisivel = await cel.locator("textarea").evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom <= window.innerHeight && r.top > 0;
  });
  confere(caixaVisivel, "no celular a caixa de escrever está dentro da tela");
  await cel.waitForFunction(() => { const n = document.querySelector('nav[aria-label="Telas"]'); return n && getComputedStyle(n).opacity === "0"; }, null, { timeout: 5000 }).catch(() => null);
  confere(await cel.locator('nav[aria-label="Telas"]').evaluate((el) => getComputedStyle(el).opacity === "0"), "a cápsula sai quando a conversa está aberta");
  await cel.screenshot({ path: path.join(FOTOS, "11-celular-conversa.png") });
  // a supervisora nao ve a conversa da Mariana (dona: Miecio) na fila; ve na aba do setor se for do setor dela
  await cel.click('button[aria-label="Voltar pra lista"]');
  await cel.waitForTimeout(500);
  confere((await cel.locator("aside >> text=Mariana Exemplo").count()) === 0, "lead com dona some da fila dos outros");

  console.log(`\n${ok} ok · ${erros.length} erros`);
  if (pageErrors.length) console.log("erros de console:", pageErrors);
  confere(pageErrors.length === 0, "console sem erro");
  await browser.close();
  process.exit(erros.length ? 1 : 0);
})().catch((e) => {
  console.error("FALHOU:", e);
  process.exit(1);
});
