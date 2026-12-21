/*
 * Meta simulada (Cloud API) pro teste das travas contra banimento.
 *   PORTA=5722 node testes/mock-meta.cjs
 * O servidor do VittaConsult sobe com WHATSAPP_PROVIDER=meta, META_GRAPH_BASE=http://localhost:5722,
 * META_ACCESS_TOKEN/META_PHONE_NUMBER_ID/META_WABA_ID falsos. Dados fictícios.
 * POST /__set { qualidade, podeEnviar } muda a saúde do número; GET /__envios conta o que saiu; /__zerar recomeça.
 */
const http = require("node:http");
const PORTA = Number(process.env.PORTA || 5722);
let estado = { qualidade: "GREEN", podeEnviar: "AVAILABLE" };
const envios = [];
const MODELOS = [
  { name: "lembrete_consulta_teste", language: "pt_BR", status: "APPROVED", category: "UTILITY", components: [{ type: "BODY", text: "Olá, {{1}}! Passando pra lembrar do seu atendimento na Vittalis Saúde." }] },
  { name: "promo_teste", language: "pt_BR", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: "Novidade na clínica, {{1}}!" }] },
];
const json = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    const u = new URL(req.url, "http://x");
    const p = u.pathname.replace(/^\/v\d+\.\d+/, "");
    if (p === "/__set") { estado = { ...estado, ...JSON.parse(corpo || "{}") }; return json(res, 200, estado); }
    if (p === "/__envios") return json(res, 200, { envios });
    if (p === "/__zerar") { envios.length = 0; estado = { qualidade: "GREEN", podeEnviar: "AVAILABLE" }; return json(res, 200, { ok: true }); }
    if (/\/message_templates$/.test(p)) return json(res, 200, { data: MODELOS });
    if (/\/messages$/.test(p) && req.method === "POST") {
      const b = JSON.parse(corpo || "{}");
      if (b.status === "read") return json(res, 200, { success: true });
      envios.push({ tipo: b.type, modelo: b.template?.name ?? null });
      return json(res, 200, { messages: [{ id: `wamid.mock.${Date.now()}.${envios.length}` }], contacts: [{ wa_id: String(b.to || "").replace(/\D/g, "") }] });
    }
    if (req.method === "GET" && /^\/\d+$/.test(p)) {
      return json(res, 200, { display_phone_number: "+55 98 90000-0000", verified_name: "Vittalis Teste", status: "CONNECTED", quality_rating: estado.qualidade, messaging_limit_tier: "TIER_1K", health_status: { can_send_message: estado.podeEnviar } });
    }
    json(res, 404, { error: { code: 100, message: "rota simulada inexistente" } });
  });
}).listen(PORTA, () => console.log(`Meta simulada na ${PORTA}`));
