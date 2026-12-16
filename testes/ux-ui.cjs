/*
 * 🔎 Teste de UX: nenhuma tela corta texto nem estoura a largura.
 *
 * Abre cada tela (e os formulários dentro delas) em três larguras, celular (390),
 * tablet (820) e computador (1380), e acusa:
 *   - página mais larga que a janela (barra de rolagem de lado);
 *   - elemento que sai da tela pela direita;
 *   - texto cortado em botão, rótulo, chip ou título (scrollWidth > clientWidth)
 *     que NÃO seja um corte de propósito (classe truncate/line-clamp, que é das listas);
 *   - campo de digitar com menos de 90 px (vira um risco);
 *   - campo de digitar SEM limite de caracteres (maxLength), que estoura o banco.
 * Um elemento marcado com data-ux-ok="motivo" fica de fora (exceção explicada).
 *
 *   BASE=http://localhost:3077 FOTOS=/tmp/fotos node testes/ux-ui.cjs
 * Banco com a conta da direção já com a senha do teste (roda depois do chat-ui ou do ponte-ui A),
 * ou banco novo: entra com a provisória e cria a senha na hora. Outra senha = SENHA=... no ambiente.
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.BASE || "http://localhost:3077";
const FOTOS = process.env.FOTOS || path.join(__dirname, "fotos", "ux");
fs.mkdirSync(FOTOS, { recursive: true });
const SENHA_NOVA = "Teste-Vitta-2026!";
const LARGURAS = [
  { nome: "celular", w: 390, h: 844, movel: true },
  { nome: "tablet", w: 820, h: 1180, movel: true },
  { nome: "computador", w: 1380, h: 860, movel: false },
];

async function entrar(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  await page.fill("#email", "miecio");
  // SENHA=... quando a base já tem outra senha (depois da rodada B, que define uma na Equipe)
  await page.fill("#senha", process.env.SENHA || "vittalis123");
  await page.click("button[type=submit]");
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

/** roda dentro da página: devolve a lista de problemas de corte */
function varrer() {
  const out = [];
  const vw = document.documentElement.clientWidth;
  const desc = (el) => {
    const t = (el.innerText || el.value || el.placeholder || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 60);
    const id = el.getAttribute("data-testid") || el.id || "";
    return `<${el.tagName.toLowerCase()}${id ? " " + id : ""}> "${t}"`;
  };
  if (document.documentElement.scrollWidth > vw + 1) out.push(`página mais larga que a janela: ${document.documentElement.scrollWidth}px > ${vw}px`);
  for (const el of document.querySelectorAll("button, label, h1, h2, h3, p, span, a, code, th, td, input, select, textarea")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (el.closest("[data-ux-ok]")) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.opacity === "0") continue;
    if (r.right > vw + 1 && cs.position !== "fixed" && !el.closest("[style*='overflow'], .overflow-x-auto, [class*='overflow-x']")) out.push(`sai da tela pela direita (${Math.round(r.right)} > ${vw}): ${desc(el)}`);
    if (el.matches("input, select, textarea")) {
      const t = el.getAttribute("type");
      if (t === "checkbox" || t === "radio" || t === "hidden" || t === "file") continue;
      if (r.width < 90) out.push(`campo com ${Math.round(r.width)} px (menos de 90): ${desc(el)}`);
      // 📏 16/12 (o dono: "não quero campo livre pra estourar o caractere do banco"): todo campo de digitar tem limite
      const deTexto = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && ["text", "email", "search", "password", "tel", "url", null, ""].includes(t));
      if (deTexto && !(el.maxLength > 0)) out.push(`campo sem limite de caracteres (maxLength): ${desc(el)}`);
      continue;
    }
    const intencional = el.classList.contains("truncate") || /line-clamp/.test(el.className) || el.closest(".truncate, [class*='line-clamp'], pre");
    if (intencional) continue;
    if (el.scrollWidth > el.clientWidth + 2 && (cs.overflow !== "visible" || cs.overflowX !== "visible" || cs.textOverflow === "ellipsis")) {
      // quem rola de lado de propósito (fileira de atalhos) não é corte
      if (cs.overflowX === "auto" || cs.overflowX === "scroll") continue;
      out.push(`texto cortado (${el.scrollWidth} > ${el.clientWidth}): ${desc(el)}`);
    }
  }
  return [...new Set(out)];
}

const TELAS = [
  { nome: "conversas", url: "/painel/conversas" },
  { nome: "conversa-aberta", url: "/painel/conversas", depois: async (page) => { await page.locator(".vc-linha").first().click(); await page.waitForSelector("textarea", { timeout: 10000 }); } },
  { nome: "cartao", url: "/painel/conversas", depois: async (page) => { await page.locator(".vc-linha").first().click(); await page.click("button[aria-label='Cartão de agendamento']"); await page.waitForSelector("[data-testid=previa-cartao]"); await page.locator("[data-testid=cartao-com-pagamento]").click(); await page.locator("[data-testid=cartao-forma] button:has-text('Crédito')").click(); } },
  { nome: "transferir", url: "/painel/conversas", depois: async (page) => { await page.locator(".vc-linha").first().click(); await page.click("button[aria-label=Transferir]"); await page.waitForSelector("text=Passar para"); } },
  { nome: "renomear", url: "/painel/conversas", depois: async (page) => { await page.locator(".vc-linha").first().click(); await page.click("header button:has(p)"); await page.waitForSelector("#rn-nome"); } },
  { nome: "potenciais", url: "/painel/potenciais" },
  { nome: "pacientes", url: "/painel/pacientes" },
  { nome: "respostas", url: "/painel/respostas", depois: async (page) => { await page.click("button:has-text('Nova resposta')"); await page.waitForSelector("[data-testid=form-resposta]"); await page.fill("#rp-titulo", "Endereço da clínica"); } },
  { nome: "equipe", url: "/painel/equipe", depois: async (page) => { await page.click("button:has-text('Nova pessoa')"); await page.waitForSelector("[data-testid=form-nova-pessoa]"); await page.fill("#np-nome", "Ana Clara de Souza Exemplo"); } },
  { nome: "integracao", url: "/painel/integracao" },
  { nome: "whatsapp", url: "/painel/conexao" },
  { nome: "anuncios", url: "/painel/anuncios" },
  { nome: "auditoria", url: "/painel/auditoria" },
];

(async () => {
  const browser = await chromium.launch();
  let total = 0;
  const pageErrors = [];
  for (const L of LARGURAS) {
    const ctx = await browser.newContext({ viewport: { width: L.w, height: L.h }, deviceScaleFactor: 1, isMobile: L.movel, hasTouch: L.movel, timezoneId: "America/Fortaleza", locale: "pt-BR" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => pageErrors.push(`${L.nome}: ${e}`));
    await entrar(page);
    for (const T of TELAS) {
      await page.goto(`${BASE}${T.url}`, { waitUntil: "load" });
      await page.waitForTimeout(600);
      try {
        if (T.depois) await T.depois(page);
      } catch (e) {
        console.log(`  ✗ ${L.nome} · ${T.nome}: não consegui abrir (${String(e).split("\n")[0]})`);
        total++;
        continue;
      }
      await page.waitForTimeout(500);
      const problemas = await page.evaluate(varrer);
      total += problemas.length;
      console.log(`  ${problemas.length ? "✗" : "✓"} ${L.nome} · ${T.nome}${problemas.length ? ` · ${problemas.length} problema(s)` : ""}`);
      for (const p of problemas.slice(0, 8)) console.log(`      - ${p}`);
      if (problemas.length || process.env.FOTOS_TUDO) await page.screenshot({ path: path.join(FOTOS, `${L.nome}-${T.nome}.png`), fullPage: !T.depois });
    }
    await ctx.close();
  }
  await browser.close();
  if (pageErrors.length) console.log("Erros no console:", pageErrors);
  console.log(total === 0 && !pageErrors.length ? "\nUX: nenhuma tela corta texto nem estoura a largura ✅" : `\nUX: ${total} problema(s) de corte${pageErrors.length ? ` e ${pageErrors.length} erro(s) no console` : ""} ❌`);
  process.exit(total === 0 && !pageErrors.length ? 0 : 1);
})();
