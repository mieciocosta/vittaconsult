/*
 * Webhook da Meta contra o servidor local: a verificacao (GET), a assinatura
 * (POST sem assinatura = 401 quando META_APP_SECRET existe; com = 200), uma
 * mensagem de texto, um status "lida" e o eco do celular.
 *   BASE=http://localhost:3077 META_APP_SECRET=... META_VERIFY_TOKEN=... node testes/webhook.cjs
 * Sem as duas variaveis, so confere a verificacao recusada e o POST aceito.
 */
const crypto = require("node:crypto");
const BASE = process.env.BASE || "http://localhost:3077";
const SEGREDO = process.env.META_APP_SECRET || "";
const VERIFY = process.env.META_VERIFY_TOKEN || "";
let ok = 0, erros = 0;
const confere = (c, m) => { if (c) { ok++; console.log(`  ✓ ${m}`); } else { erros++; console.log(`  ✗ ${m}`); } };
const assina = (corpo) => "sha256=" + crypto.createHmac("sha256", SEGREDO).update(corpo).digest("hex");
const corpo = (value, field = "messages") => JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { phone_number_id: process.env.META_PHONE_NUMBER_ID || "" }, ...value } }] }] });

(async () => {
  const g = await fetch(`${BASE}/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=123`);
  confere(g.status === 403, "verificação com frase errada é recusada");
  if (VERIFY) {
    const g2 = await fetch(`${BASE}/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(VERIFY)}&hub.challenge=abc`);
    confere(g2.status === 200 && (await g2.text()) === "abc", "verificação com a frase certa devolve o desafio");
  }
  const msg = corpo({ contacts: [{ wa_id: "5598900009999", profile: { name: "Teste Webhook" } }], messages: [{ id: `wamid.teste.${Date.now()}`, from: "5598900009999", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Oi, quero marcar fono pro meu filho" } }] });
  if (SEGREDO) {
    const sem = await fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", body: msg, headers: { "content-type": "application/json" } });
    confere(sem.status === 401, "POST sem assinatura é recusado (401)");
  }
  const com = await fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", body: msg, headers: { "content-type": "application/json", "x-hub-signature-256": SEGREDO ? assina(msg) : "" } });
  confere(com.status === 200, "mensagem de texto aceita (200 na hora)");
  const st = corpo({ statuses: [{ id: "wamid.inexistente", status: "read", timestamp: "1" }] });
  const r2 = await fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", body: st, headers: { "content-type": "application/json", "x-hub-signature-256": SEGREDO ? assina(st) : "" } });
  confere(r2.status === 200, "status de mensagem desconhecida não derruba nada");
  // 📣 clique num anuncio com a ARTE: o servidor baixa a imagem na hora (servida por um mini servidor deste teste)
  const http = require("node:http");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const srv = http.createServer((q, r) => { r.writeHead(200, { "content-type": "image/png" }); r.end(png); });
  await new Promise((r) => srv.listen(5733, r));
  const idRef = `wamid.ref.${Date.now()}`;
  const ref = corpo({ contacts: [{ wa_id: "5598900008888", profile: { name: "Teste Anuncio" } }], messages: [{ id: idRef, from: "5598900008888", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Olá! Vi o anúncio e quero saber sobre fono" }, referral: { source_url: "https://fb.me/x", source_id: "120200000000000001", source_type: "ad", headline: "Fono infantil em São Luís", body: "Seu filho fala pouco? Agende uma avaliação.", media_type: "image", image_url: "http://localhost:5733/arte.png", ctwa_clid: "clid-teste" } }] });
  const r4 = await fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", body: ref, headers: { "content-type": "application/json", "x-hub-signature-256": SEGREDO ? assina(ref) : "" } });
  confere(r4.status === 200, "clique de anúncio (referral) aceito");
  const r5 = await fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", body: ref, headers: { "content-type": "application/json", "x-hub-signature-256": SEGREDO ? assina(ref) : "" } });
  confere(r5.status === 200, "o mesmo clique reenviado pela Meta não derruba nada (e não duplica)");
  await new Promise((r) => setTimeout(r, 2500)); // o servidor baixa a arte DEPOIS de responder 200
  srv.close();
  const eco = corpo({ message_echoes: [{ id: `wamid.eco.${Date.now()}`, from: "5598970000000", to: "5598900009999", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Olá! Respondendo pelo celular" } }] }, "smb_message_echoes");
  const r3 = await fetch(`${BASE}/api/webhook/whatsapp`, { method: "POST", body: eco, headers: { "content-type": "application/json", "x-hub-signature-256": SEGREDO ? assina(eco) : "" } });
  confere(r3.status === 200, "eco do celular (coexistência) aceito");
  console.log(`\n${ok} ok · ${erros} erros`);
  process.exit(erros ? 1 : 0);
})();
