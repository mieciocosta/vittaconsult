import "server-only";
import crypto from "node:crypto";
import { paraJpeg, paraMp3, paraMp4, paraNotaDeVoz, AVISO_AUDIO_FALHOU } from "./audio";

/**
 * O WhatsApp oficial da Meta (Cloud API). Nada de Z-API, Evolution ou
 * qualquer gateway nao oficial: so o numero configurado aqui, dentro das
 * politicas da Meta.
 *
 * Variaveis no Railway (NUNCA no codigo, nem no chat):
 *   META_ACCESS_TOKEN      token permanente do usuario do sistema
 *   META_PHONE_NUMBER_ID   o numero do VittaConsult (so ele e aceito)
 *   META_WABA_ID           a conta do WhatsApp Business (pros modelos)
 *   META_APP_SECRET        confere a assinatura do webhook
 *   META_VERIFY_TOKEN      a frase combinada na hora de ligar o webhook
 *   WHATSAPP_PROVIDER=meta chave geral: sem ela NADA sai (desligamento de emergencia)
 *   META_GRAPH_BASE        so em teste (Meta simulada)
 *
 * Herdado do VittaHub: erro da Meta traduzido pra quem atende, nova
 * tentativa SO em erro passageiro (a Meta respondeu erro = nao duplica),
 * 1 mensagem por segundo, audio convertido pra nota de voz com plano B em MP3.
 */

const VERSAO = "v21.0";
const TIMEOUT_MS = 30000;

const env = (k: string) => String(process.env[k] ?? "").trim();
const token = () => env("META_ACCESS_TOKEN");
export const numeroId = () => env("META_PHONE_NUMBER_ID");
const wabaId = () => env("META_WABA_ID");
const appSecret = () => env("META_APP_SECRET");
export const verifyToken = () => env("META_VERIFY_TOKEN");

/** A chave geral esta ligada e as credenciais existem: pode mandar mensagem. */
export const envioLigado = () => env("WHATSAPP_PROVIDER").toLowerCase() === "meta" && !!token() && !!numeroId();
export const credenciais = () => !!token() && !!numeroId();

/** O que falta configurar, em portugues, pra tela da Conexao. */
export function oQueFalta() {
  const falta: string[] = [];
  if (!token()) falta.push("META_ACCESS_TOKEN");
  if (!numeroId()) falta.push("META_PHONE_NUMBER_ID");
  if (!wabaId()) falta.push("META_WABA_ID");
  if (!appSecret()) falta.push("META_APP_SECRET");
  if (!verifyToken()) falta.push("META_VERIFY_TOKEN");
  if (env("WHATSAPP_PROVIDER").toLowerCase() !== "meta") falta.push("WHATSAPP_PROVIDER=meta");
  return falta;
}

function base() {
  const b = env("META_GRAPH_BASE");
  return b ? b.replace(/\/+$/, "") : `https://graph.facebook.com/${VERSAO}`;
}

type RespostaGraph = { ok: boolean; status: number; json: Record<string, unknown> & { error?: ErroMeta } };
type ErroMeta = { code?: number; message?: string; is_transient?: boolean; error_data?: { details?: string } };

async function graph(caminho: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<RespostaGraph> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token()}` };
  let payload: BodyInit | undefined;
  if (opts.form) payload = opts.form;
  else if (opts.body) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(opts.body);
  }
  let r: Response;
  try {
    r = await fetch(`${base()}${caminho}`, { method: opts.method ?? "GET", headers, body: payload, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    // erro de rede vem com a URL: sem ela, pra nenhum token aparecer em tela ou log
    throw new Error(String((e as Error).message || "falha de rede").replace(/https?:\/\/\S+/g, "[Meta]").slice(0, 200));
  }
  const txt = await r.text();
  let json: RespostaGraph["json"] = {};
  try {
    json = JSON.parse(txt);
  } catch {
    json = { raw: txt.slice(0, 300) };
  }
  return { ok: r.ok && !json.error, status: r.status, json };
}

/* ─── Erros em portugues de gente (e o que a atendente le) ─────────────── */
const CODIGOS_PASSAGEIROS = new Set([1, 2, 131000, 131016, 133004, 133005]);

export function traduzirErroMeta(json: { error?: ErroMeta } | ErroMeta | undefined): string {
  const e: ErroMeta = (json && "error" in json && json.error ? json.error : (json as ErroMeta | undefined)) ?? {};
  const cod = Number(e.code);
  if (cod === 131047) return "Passaram 24h desde a última mensagem do cliente. Fora dessa janela, só sai modelo aprovado pela Meta.";
  if (cod === 131026) return "Este número não recebe mensagens pelo WhatsApp (sem WhatsApp, app muito antigo ou não aceitou os termos).";
  if (cod === 131049) return "A Meta segurou esta mensagem para não cansar o cliente. Tente depois de 24h.";
  if (cod === 131050) return "O cliente pediu para não receber mensagens de marketing da clínica.";
  if (cod === 131056) return "Muitas mensagens seguidas para o mesmo cliente. Espere alguns segundos e tente de novo.";
  if (cod === 130429 || cod === 131048) return "O WhatsApp pediu para diminuir o ritmo de envio. Aguarde e tente de novo.";
  if (cod === 131031 || cod === 368) return "A conta do WhatsApp da clínica está restrita pela Meta. Veja o Gerenciador do WhatsApp.";
  if (cod === 131042) return "Problema de pagamento na conta do WhatsApp. Confira o Gerenciador do WhatsApp.";
  if (cod === 131053 || cod === 131052) return "O WhatsApp não aceitou o arquivo (formato ou tamanho). Tente outro formato.";
  if (cod >= 132000 && cod < 133000) return `O modelo de mensagem foi recusado pela Meta (${e.message || cod}).`;
  if (CODIGOS_PASSAGEIROS.has(cod) || e.is_transient === true) return "O WhatsApp (Meta) ficou instável e não aceitou agora, mesmo tentando 3 vezes. Toque em Reenviar daqui a pouco.";
  if (cod === 190) return "O token da API oficial expirou ou é inválido. A direção troca o META_ACCESS_TOKEN no Railway.";
  if (cod === 100 || cod === 131009 || cod === 131008)
    return `O WhatsApp recusou um dado do envio${e.error_data?.details ? `: ${String(e.error_data.details).slice(0, 140)}` : "."}`;
  return `O WhatsApp recusou o envio${e.message ? `: ${String(e.message).slice(0, 160)}` : "."}`;
}

const erroPassageiro = (status: number, json: RespostaGraph["json"]) => {
  const cod = Number(json?.error?.code);
  return CODIGOS_PASSAGEIROS.has(cod) || json?.error?.is_transient === true || (status >= 500 && status < 600 && !!json?.error);
};
const ESPERAS_MS = String(process.env.META_ESPERAS_REENVIO || "2000,5000")
  .split(",")
  .map(Number)
  .filter((n) => n >= 0);

/* No maximo 1 mensagem por segundo, a casa inteira (trava do VittaHub). */
let proximaVez = 0;
async function aguardarVez() {
  const agora = Date.now();
  const espera = Math.max(0, proximaVez - agora);
  proximaVez = Math.max(agora, proximaVez) + 1000;
  if (espera) await new Promise((ok) => setTimeout(ok, espera));
}

/** waIdContato: como a Meta chama o cliente (o celular do Brasil as vezes sem o 9 extra). */
export type ResultadoEnvio = { ok: true; waId: string | null; waIdContato?: string | null } | { ok: false; erro: string; codigo: number | null };

/** Modo de teste: sem a API oficial, a Meta e fingida (lib/demo.ts). Com ela configurada, nunca. */
const simulado = () => !envioLigado() && String(process.env.VITTACONSULT_DEMO ?? "").trim().toLowerCase() === "true";

async function enviar(para: string, tipo: string, conteudo: unknown, extra: Record<string, unknown> = {}): Promise<ResultadoEnvio> {
  if (simulado()) {
    const { simularEnvio } = await import("./demo");
    const c = conteudo as { body?: string; caption?: string } | undefined;
    return simularEnvio(para, tipo === "text" ? "TEXTO" : tipo === "template" ? "MODELO" : "TEXTO", c?.body ?? c?.caption ?? null);
  }
  if (!envioLigado()) return { ok: false, erro: "O envio pelo WhatsApp está desligado (falta configurar a API oficial).", codigo: null };
  await aguardarVez();
  const body = { messaging_product: "whatsapp", recipient_type: "individual", to: `+${para.replace(/\D/g, "")}`, type: tipo, [tipo]: conteudo, ...extra };
  let r = await graph(`/${numeroId()}/messages`, { method: "POST", body });
  for (let i = 0; !r.ok && erroPassageiro(r.status, r.json) && i < ESPERAS_MS.length; i++) {
    console.warn(`[vittaconsult] Meta instável (código ${r.json?.error?.code || r.status}), nova tentativa em ${ESPERAS_MS[i]} ms`);
    await new Promise((ok) => setTimeout(ok, ESPERAS_MS[i]));
    await aguardarVez();
    r = await graph(`/${numeroId()}/messages`, { method: "POST", body });
  }
  if (!r.ok) {
    console.error("[vittaconsult] Meta recusou o envio:", r.status, r.json?.error?.code ?? "");
    return { ok: false, erro: traduzirErroMeta(r.json), codigo: Number(r.json?.error?.code) || null };
  }
  const msgs = r.json.messages as { id?: string }[] | undefined;
  const contatos = r.json.contacts as { wa_id?: string }[] | undefined;
  return { ok: true, waId: msgs?.[0]?.id ?? null, waIdContato: contatos?.[0]?.wa_id ?? null };
}

const comCitacao = (respostaA?: string | null) => (respostaA ? { context: { message_id: respostaA } } : {});

/** Texto (limite da Meta: 4096 por mensagem; o maior sai em partes). */
export async function enviarTexto(para: string, texto: string, respostaA?: string | null): Promise<ResultadoEnvio> {
  const partes: string[] = [];
  let resto = texto;
  while (resto.length > 4096) {
    let corte = resto.lastIndexOf("\n", 4096);
    if (corte < 2000) corte = 4096;
    partes.push(resto.slice(0, corte));
    resto = resto.slice(corte).replace(/^\n/, "");
  }
  partes.push(resto);
  let ultima: ResultadoEnvio = { ok: false, erro: "Mensagem vazia.", codigo: null };
  for (const [i, p] of partes.entries()) {
    if (!p.trim()) continue;
    ultima = await enviar(para, "text", { preview_url: /https?:\/\//.test(p), body: p }, i === 0 ? comCitacao(respostaA) : {});
    if (!ultima.ok) return ultima;
  }
  return ultima;
}

/* ─── Midia ──────────────────────────────────────────────────────────── */
export type TipoMidiaMeta = "image" | "audio" | "video" | "document" | "sticker";
const LIMITE_MB: Record<TipoMidiaMeta, number> = { image: 5, audio: 16, video: 16, document: 100, sticker: 0.5 };

async function subirMidia(buf: Buffer, mime: string, nome: string) {
  const fd = new FormData();
  fd.set("messaging_product", "whatsapp");
  fd.set("type", mime);
  fd.set("file", new Blob([new Uint8Array(buf)], { type: mime }), nome);
  const r = await graph(`/${numeroId()}/media`, { method: "POST", form: fd });
  const id = r.json?.id as string | undefined;
  if (!r.ok || !id) {
    const e = new Error(traduzirErroMeta(r.json)) as Error & { codigo?: number };
    e.codigo = Number(r.json?.error?.code) || undefined;
    throw e;
  }
  return id;
}

export type MidiaPronta = { buf: Buffer; mime: string; nome: string };

/**
 * Prepara o arquivo no formato que o WhatsApp aceita, ANTES de guardar no
 * CRM: assim o que fica na conversa e exatamente o que o cliente recebeu.
 */
export async function prepararMidia(tipo: TipoMidiaMeta, buf: Buffer, mime: string, nome: string): Promise<MidiaPronta> {
  if (tipo === "audio") {
    try {
      const ogg = await paraNotaDeVoz(buf);
      return { buf: ogg, mime: "audio/ogg", nome: "audio.ogg" };
    } catch (e) {
      console.error("[vittaconsult] conversão de áudio:", String((e as Error).message).slice(0, 160));
      throw new Error(AVISO_AUDIO_FALHOU);
    }
  }
  if (tipo === "image" && (!/^image\/(jpeg|png)$/.test(mime) || buf.length > LIMITE_MB.image * 1048576)) {
    return { buf: await paraJpeg(buf), mime: "image/jpeg", nome: nome.replace(/\.[^.]+$/, "") + ".jpg" };
  }
  if (tipo === "video" && !/^video\/(mp4|3gpp)$/.test(mime)) {
    return { buf: await paraMp4(buf), mime: "video/mp4", nome: nome.replace(/\.[^.]+$/, "") + ".mp4" };
  }
  return { buf, mime, nome };
}

/** Manda a midia JA preparada (prepararMidia). Audio sai como nota de voz; recusada, vai em MP3. */
export async function enviarMidia(
  para: string,
  tipo: TipoMidiaMeta,
  m: MidiaPronta,
  opts: { legenda?: string | null; respostaA?: string | null } = {},
): Promise<ResultadoEnvio> {
  if (simulado()) {
    const { simularEnvio } = await import("./demo");
    const t = tipo === "image" ? "IMAGEM" : tipo === "audio" ? "AUDIO" : tipo === "video" ? "VIDEO" : "DOCUMENTO";
    return simularEnvio(para, t, opts.legenda ?? null, { buf: m.buf, mime: m.mime });
  }
  if (!envioLigado()) return { ok: false, erro: "O envio pelo WhatsApp está desligado (falta configurar a API oficial).", codigo: null };
  const lim = LIMITE_MB[tipo];
  if (m.buf.length > lim * 1048576) {
    return { ok: false, erro: `O WhatsApp aceita ${tipo === "video" ? "vídeo" : "arquivo"} de até ${lim} MB e este tem ${(m.buf.length / 1048576).toFixed(1)} MB.`, codigo: null };
  }
  let id: string;
  try {
    id = await subirMidia(m.buf, m.mime, m.nome);
  } catch (e) {
    const err = e as Error & { codigo?: number };
    if (tipo === "audio" && (err.codigo === 131053 || err.codigo === 131052 || err.codigo === 100)) return audioComoMp3(para, m.buf);
    return { ok: false, erro: err.message, codigo: err.codigo ?? null };
  }
  const obj: Record<string, unknown> = { id };
  if (opts.legenda && (tipo === "image" || tipo === "video" || tipo === "document")) obj.caption = opts.legenda.slice(0, 1024);
  if (tipo === "document") obj.filename = m.nome;
  if (tipo === "audio") obj.voice = true;
  const r = await enviar(para, tipo, obj, comCitacao(opts.respostaA));
  if (!r.ok && tipo === "audio" && (r.codigo === 131053 || r.codigo === 131052 || r.codigo === 100)) {
    console.warn(`[vittaconsult] nota de voz recusada (${r.codigo}), indo como MP3`);
    return audioComoMp3(para, m.buf);
  }
  return r;
}

async function audioComoMp3(para: string, ogg: Buffer): Promise<ResultadoEnvio> {
  try {
    const mp3 = await paraMp3(ogg);
    const id = await subirMidia(mp3, "audio/mpeg", "audio.mp3");
    return enviar(para, "audio", { id });
  } catch (e) {
    return { ok: false, erro: (e as Error).message || AVISO_AUDIO_FALHOU, codigo: null };
  }
}

/** Reacao da equipe (emoji vazio tira a reacao). */
export async function enviarReacao(para: string, alvoWaId: string, emoji: string): Promise<ResultadoEnvio> {
  if (!alvoWaId.startsWith("wamid.")) return { ok: true, waId: null }; // mensagem do simulador ou sem id da Meta
  return enviar(para, "reaction", { message_id: alvoWaId, emoji });
}

/**
 * Tracinhos azuis pro cliente quando a atendente abre a conversa, e o
 * "digitando..." enquanto ela responde. Falhar aqui nunca atrapalha nada.
 */
export async function marcarComoLida(waIdMensagem: string, digitando = false) {
  if (!envioLigado() || !waIdMensagem || !waIdMensagem.startsWith("wamid.")) return;
  const body: Record<string, unknown> = { messaging_product: "whatsapp", status: "read", message_id: waIdMensagem };
  if (digitando) body.typing_indicator = { type: "text" };
  await graph(`/${numeroId()}/messages`, { method: "POST", body }).catch(() => null);
}

/* ─── Modelos (fora da janela de 24h so eles saem) ────────────────────── */
export type ModeloMeta = {
  nome: string;
  idioma: string;
  categoria: string;
  corpo: string;
  variaveis: number;
  cabecalho: string | null;
  rodape: string | null;
  botoes: string[];
};

let cacheModelos: { quando: number; lista: ModeloMeta[] } | null = null;
/** Modelo aprovado, recusado ou pausado na Meta (webhook): a lista e lida de novo. */
export const esquecerModelos = () => {
  cacheModelos = null;
};

export async function listarModelos(forcar = false): Promise<ModeloMeta[]> {
  if (!credenciais() || !wabaId()) return [];
  if (!forcar && cacheModelos && Date.now() - cacheModelos.quando < 5 * 60000) return cacheModelos.lista;
  const r = await graph(`/${wabaId()}/message_templates?status=APPROVED&limit=100&fields=name,language,status,category,components`);
  if (!r.ok) throw new Error(traduzirErroMeta(r.json));
  type Comp = { type: string; text?: string; format?: string; buttons?: { text: string }[] };
  const dados = (r.json.data as { name: string; language: string; status: string; category: string; components: Comp[] }[]) ?? [];
  const lista = dados
    .filter((t) => t.status === "APPROVED")
    .map((t) => {
      const corpo = t.components.find((c) => c.type === "BODY")?.text ?? "";
      const cab = t.components.find((c) => c.type === "HEADER");
      return {
        nome: t.name,
        idioma: t.language,
        categoria: t.category,
        corpo,
        variaveis: new Set(corpo.match(/\{\{\d+\}\}/g) ?? []).size,
        cabecalho: cab?.format === "TEXT" ? (cab.text ?? null) : null,
        rodape: t.components.find((c) => c.type === "FOOTER")?.text ?? null,
        botoes: t.components.find((c) => c.type === "BUTTONS")?.buttons?.map((b) => b.text) ?? [],
      };
    });
  cacheModelos = { quando: Date.now(), lista };
  return lista;
}

/** O texto do modelo com as variaveis preenchidas (o que fica na conversa). */
export function textoDoModelo(m: ModeloMeta, parametros: string[]) {
  const corpo = m.corpo.replace(/\{\{(\d+)\}\}/g, (_x, n: string) => parametros[Number(n) - 1] ?? `{{${n}}}`);
  return [m.cabecalho, corpo, m.rodape].filter(Boolean).join("\n\n");
}

export async function enviarModelo(para: string, m: ModeloMeta, parametros: string[]): Promise<ResultadoEnvio> {
  const limpar = (v: string) => v.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, 300) || "-";
  const components = m.variaveis ? [{ type: "body", parameters: parametros.slice(0, m.variaveis).map((p) => ({ type: "text", text: limpar(p) })) }] : [];
  return enviar(para, "template", { name: m.nome, language: { code: m.idioma }, ...(components.length ? { components } : {}) });
}

/* ─── Entrada ─────────────────────────────────────────────────────────── */

/** A mensagem veio mesmo da Meta? Confere o X-Hub-Signature-256 com a chave do app. */
export function assinaturaValida(corpoBruto: string, assinatura: string | null) {
  const segredo = appSecret();
  if (!segredo) {
    // Sem a chave, aceita pra nao travar o primeiro teste, e avisa (a tela da Conexao tambem avisa)
    console.warn("[vittaconsult] META_APP_SECRET ausente: webhook sem conferência de assinatura.");
    return true;
  }
  const a = String(assinatura || "");
  if (!a.startsWith("sha256=")) return false;
  const esperado = "sha256=" + crypto.createHmac("sha256", segredo).update(corpoBruto).digest("hex");
  const x = Buffer.from(a);
  const y = Buffer.from(esperado);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
export const temAppSecret = () => !!appSecret();

/** O link da midia recebida vale poucos minutos e so abre com o token: baixa na hora. */
export async function baixarMidia(mediaId: string, maxBytes = 100 * 1048576): Promise<{ buf: Buffer; mime: string } | null> {
  try {
    const info = await graph(`/${encodeURIComponent(mediaId)}?phone_number_id=${numeroId()}`);
    const url = info.json?.url as string | undefined;
    if (!info.ok || !url) return null;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token()}` }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > maxBytes) return null;
    const mime = String((info.json.mime_type as string) || r.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
    return { buf, mime };
  } catch (e) {
    console.warn("[vittaconsult] mídia da Meta:", String((e as Error).message).slice(0, 120));
    return null;
  }
}

/* ─── Diagnostico (tela Conexao) e saude do numero (lib/travas.ts) ───── */
/* health_status.can_send_message = AVAILABLE | LIMITED | BLOCKED: LIMITED e
   BLOCKED pausam os modelos (regra do VittaHub). Guardado 30 s. */
export type EstadoNumero = {
  display_phone_number?: string;
  verified_name?: string;
  status?: string;
  quality_rating?: string;
  platform_type?: string;
  is_on_biz_app?: boolean;
  messaging_limit_tier?: string;
  name_status?: string;
  health_status?: { can_send_message?: string; entities?: { entity_type?: string; can_send_message?: string; errors?: { error_description?: string; error_code?: number }[] }[] };
};
let cacheNumero: { em: number; v: EstadoNumero | { erro: string } } | null = null;
export async function statusNumero({ forcar = false } = {}): Promise<EstadoNumero | { erro: string } | null> {
  if (!credenciais()) return null;
  if (!forcar && cacheNumero && Date.now() - cacheNumero.em < 30000) return cacheNumero.v;
  const campos = "display_phone_number,verified_name,status,quality_rating,platform_type,is_on_biz_app";
  let r = await graph(`/${numeroId()}?fields=${campos},messaging_limit_tier,name_status,health_status`);
  if (!r.ok) r = await graph(`/${numeroId()}?fields=${campos}`);
  const v = r.ok ? (r.json as EstadoNumero) : { erro: traduzirErroMeta(r.json) };
  cacheNumero = { em: Date.now(), v };
  return v;
}
