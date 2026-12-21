/*
 * 🛡️ As travas contra banimento num Chromium de verdade, com a Meta simulada.
 * Banco NOVO. Como rodar:
 *   PORTA=5722 node testes/mock-meta.cjs &
 *   (servidor com WHATSAPP_PROVIDER=meta META_ACCESS_TOKEN=x META_PHONE_NUMBER_ID=111 META_WABA_ID=222
 *    META_GRAPH_BASE=http://localhost:5722 META_HORARIO_LIVRE=1 VITTACONSULT_DEMO=true)
 *   BASE=http://localhost:3077 META=http://localhost:5722 SQL="su postgres -c 'psql -p 5499 -h /var/tmp/vcpg -d vc -f %s'" node testes/travas-ui.cjs
 * Confere: só modelo de utilidade aparece, filtro de preço e de link na tela, 2 modelos por
 * cliente na semana (tela e servidor), qualidade amarela pausa e verde libera, "cancelar a
 * consulta" não é opt-out e "parar" é, a equipe ainda responde quem pediu pra parar, e a
 * tela WhatsApp mostra a proteção.
 */
const { chromium } = require("playwright");
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const BASE = process.env.BASE || "http://localhost:3077";
const META = process.env.META || "http://localhost:5722";
const PNID = process.env.META_PHONE_NUMBER_ID || "111";
const FOTOS = process.env.FOTOS || path.join(__dirname, "fotos");
fs.mkdirSync(FOTOS, { recursive: true });
const SENHA = "Teste-Vitta-2026!";
let ok = 0;
const erros = [];
const confere = (c, m) => { if (c) { ok++; console.log(`  ✓ ${m}`); } else { erros.push(m); console.log(`  ✗ ${m}`); } };
const sql = (q) => { const f = path.join(os.tmpdir(), `travas-${Date.now()}.sql`); fs.writeFileSync(f, q); fs.chmodSync(f, 0o644); execSync(process.env.SQL.replace("%s", f), { stdio: "pipe" }); };
const valor = (q) => { const f = path.join(os.tmpdir(), `travas-${Date.now()}.sql`); fs.writeFileSync(f, q); fs.chmodSync(f, 0o644); return execSync(process.env.SQL.replace("%s", f).replace("-q -f", "-q -t -A -f"), { stdio: "pipe" }).toString().trim(); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const webhook = (field, value) => fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { phone_number_id: PNID }, ...value } }] }] }) });
const msgCliente = (wa, nome, texto) => webhook("messages", { contacts: [{ wa_id: wa, profile: { name: nome } }], messages: [{ id: `wamid.cli.${Date.now()}.${Math.random()}`, from: wa, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: texto } }] });

(async () => {
  await fetch(`${META}/__zerar`);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1380, height: 860 }, timezoneId: "America/Fortaleza", locale: "pt-BR" });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  // login (banco novo: cria a senha)
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  await page.fill("#email", "miecio");
  await page.fill("#senha", "vittalis123");
  await page.click("button[type=submit]");
  await page.waitForURL(/trocar-senha/, { timeout: 20000 });
  await page.fill("#atual", "vittalis123");
  await page.fill("#nova", SENHA);
  await page.fill("#confirma", SENHA);
  await page.click("button[type=submit]");
  await page.waitForURL(/painel\/conversas/, { timeout: 20000 });

  const lista = (await (await page.request.get(`${BASE}/api/conversas?caixa=leads`)).json()).conversas;
  const mariana = lista.find((c) => /Mariana/.test(c.nome));
  confere(!!mariana, "a conversa de exemplo da Mariana existe");
  // a Mariana escreveu há 30h: a janela fechou, só modelo sai
  sql(`UPDATE conversas SET "ultimaDoClienteEm" = NOW() - interval '30 hours' WHERE id = '${mariana.id}';`);

  const api = (await (await page.request.get(`${BASE}/api/modelos?c=${mariana.id}`)).json());
  confere(api.modelos.length === 1 && api.modelos[0].nome === "lembrete_consulta_teste", "só o modelo de UTILIDADE aparece (o de marketing fica de fora)");
  confere(api.ocultos === 1 && api.travas?.ok === true, "a tela sabe que 1 de marketing ficou de fora e que as travas deixam sair");

  await page.goto(`${BASE}/painel/conversas?c=${mariana.id}`, { waitUntil: "load" });
  await page.click("text=Escolher modelo", { timeout: 15000 });
  await page.waitForSelector("[data-testid=regras-modelo]");
  confere(await page.isVisible("text=modelo de marketing ficou de fora"), "a folha avisa que o modelo de marketing ficou de fora");
  await page.click("text=lembrete consulta teste");
  await page.fill("input[placeholder='Variável {{1}}']", "Mariana, a consulta é R$ 450");
  confere(await page.isVisible("[data-testid=filtro-modelo]"), "preço no modelo: a tela avisa antes");
  confere(await page.isDisabled("text=Enviar pro cliente"), "…e não deixa enviar");
  await page.fill("input[placeholder='Variável {{1}}']", "Mariana veja bit.ly/promo");
  confere(/link fora do site/.test(await page.innerText("[data-testid=filtro-modelo]")), "link de fora no modelo: a tela avisa");
  await page.fill("input[placeholder='Variável {{1}}']", "Mariana");
  await page.screenshot({ path: path.join(FOTOS, "travas-1-modelo.png") });
  await page.click("text=Enviar pro cliente");
  await page.waitForSelector("text=Modelo enviado", { timeout: 15000 });
  let envios = (await (await fetch(`${META}/__envios`)).json()).envios;
  confere(envios.filter((e) => e.modelo).length === 1, "o 1º modelo saiu pra Meta");

  // o servidor também confere o conteúdo (tela velha em cache não fura)
  let r = await page.request.post(`${BASE}/api/conversas/${mariana.id}/mensagens`, { data: { tipo: "MODELO", nome: "lembrete_consulta_teste", parametros: ["promoção de verão"] } });
  confere(r.status() === 400 && /promoção/.test((await r.json()).erro), "o servidor recusa modelo com promoção");
  r = await page.request.post(`${BASE}/api/conversas/${mariana.id}/mensagens`, { data: { tipo: "MODELO", nome: "promo_teste", parametros: ["Mariana"] } });
  confere(r.status() === 400 && /UTILIDADE/.test((await r.json()).erro), "o servidor recusa modelo de marketing");
  r = await page.request.post(`${BASE}/api/conversas/${mariana.id}/mensagens`, { data: { tipo: "MODELO", nome: "lembrete_consulta_teste", parametros: ["Mariana"] } });
  confere(r.ok(), "o 2º modelo da semana sai");
  r = await page.request.post(`${BASE}/api/conversas/${mariana.id}/mensagens`, { data: { tipo: "MODELO", nome: "lembrete_consulta_teste", parametros: ["Mariana"] } });
  confere(r.status() === 400 && /2 modelos/.test((await r.json()).erro), "o 3º modelo da semana pro mesmo cliente é segurado");
  await page.reload({ waitUntil: "load" });
  await page.click("text=Escolher modelo", { timeout: 15000 });
  await page.waitForSelector("[data-testid=trava-modelo]");
  confere(/2 modelos/.test(await page.innerText("[data-testid=trava-modelo]")), "a folha do modelo já diz que este cliente chegou no limite");
  await page.screenshot({ path: path.join(FOTOS, "travas-2-limite.png") });
  envios = (await (await fetch(`${META}/__envios`)).json()).envios;
  confere(envios.filter((e) => e.modelo).length === 2, "na Meta chegaram só os 2 modelos permitidos");

  // saúde do número: amarela pausa, verde libera
  const outra = lista.find((c) => c.id !== mariana.id);
  await webhook("phone_number_quality_update", { display_phone_number: "5598900000000", event: "FLAGGED", current_limit: "TIER_1K" });
  await espera(1500);
  let t = (await (await page.request.get(`${BASE}/api/modelos?c=${outra.id}`)).json()).travas;
  confere(t && !t.ok && /pausados/.test(t.motivo), "qualidade rebaixada pela Meta: os modelos pausam pra todo mundo");
  await page.goto(`${BASE}/painel/conexao`, { waitUntil: "load" });
  confere(/PAUSADOS/.test(await page.innerText("[data-testid=travas]")), "a tela WhatsApp mostra os modelos pausados e o porquê");
  await page.screenshot({ path: path.join(FOTOS, "travas-3-conexao.png"), fullPage: true });
  await webhook("phone_number_quality_update", { display_phone_number: "5598900000000", event: "UNFLAGGED", current_limit: "TIER_1K" });
  await espera(1500);
  t = (await (await page.request.get(`${BASE}/api/modelos?c=${outra.id}`)).json()).travas;
  confere(t && !/pausados/.test(t.motivo ?? ""), "qualidade voltou: os modelos liberam");
  await webhook("account_update", { event: "ACCOUNT_RESTRICTION", phone_number: "5598900000000" });
  await espera(1500);
  t = (await (await page.request.get(`${BASE}/api/modelos?c=${outra.id}`)).json()).travas;
  confere(t && /pausados/.test(t.motivo ?? ""), "conta restrita pela Meta: os modelos pausam");
  await webhook("account_update", { event: "ACCOUNT_UPDATE_OK", phone_number: "5598900000000" });

  // opt-out
  await msgCliente("5598900007777", "Paula Exemplo", "Oi, quero cancelar a consulta de amanhã");
  await espera(1500);
  let paula = (await (await page.request.get(`${BASE}/api/conversas?caixa=leads&q=Paula`)).json()).conversas[0];
  confere(paula && paula.optOut === false, "\"quero cancelar a consulta\" NÃO vira opt-out");
  await msgCliente("5598900007777", "Paula Exemplo", "parar");
  await espera(1500);
  paula = (await (await page.request.get(`${BASE}/api/conversas?caixa=leads&q=Paula`)).json()).conversas[0];
  confere(paula && paula.optOut === true, "\"parar\" vira opt-out");
  t = (await (await page.request.get(`${BASE}/api/modelos?c=${paula.id}`)).json()).travas;
  confere(t && !t.ok && /não receber/.test(t.motivo), "quem pediu pra parar não recebe modelo");
  await page.goto(`${BASE}/painel/conversas?c=${paula.id}`, { waitUntil: "load" });
  await page.waitForSelector("[data-testid=aviso-optout]", { timeout: 15000 });
  confere(await page.isEnabled("textarea"), "a equipe ainda responde o que ela perguntar (dentro das 24h)");
  await page.screenshot({ path: path.join(FOTOS, "travas-4-optout.png") });

  // um contato que nunca escreveu (só a clínica pelo celular) não recebe modelo
  await webhook("smb_message_echoes", { message_echoes: [{ id: `wamid.eco.${Date.now()}`, from: "5598900006666", to: "5598900006666", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Olá, aqui é da clínica" } }], contacts: [{ wa_id: "5598900006666", profile: { name: "Fria Exemplo" } }] });
  await espera(1500);
  const fria = valor(`SELECT c.id FROM conversas c JOIN contatos k ON k.id = c."contatoId" WHERE k."waId" = '5598900006666';`);
  confere(!!fria, "o eco do celular abriu a conversa do contato");
  t = (await (await page.request.get(`${BASE}/api/modelos?c=${fria}`)).json()).travas;
  confere(t && !t.ok && /nunca escreveu/.test(t.motivo), "quem nunca escreveu pra clínica não recebe modelo (sem opt-in)");

  await page.goto(`${BASE}/painel/conexao`, { waitUntil: "load" });
  const card = await page.innerText("[data-testid=travas]");
  confere(/Modelos hoje: 2/.test(card) && /Pediram pra parar: 1/.test(card), "a tela WhatsApp conta os modelos do dia e os opt-outs");
  confere(pageErrors.length === 0, `nenhum erro na tela${pageErrors.length ? `: ${pageErrors.slice(0, 2).join(" | ")}` : ""}`);
  await browser.close();
  console.log(erros.length ? `\n❌ ${erros.length} falha(s), ${ok} ok` : `\n✅ ${ok} checagens`);
  process.exit(erros.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
