import { baixarArte } from "./anuncios";
import "server-only";
import * as wa from "./whatsapp";
import { receberMensagem, atualizarStatus, type Entrada } from "./conversas";
import { prisma } from "./prisma";
import { emitir } from "./eventos";
import { avisoQualidade, avisoConta, avisoAlerta, avisoModelo } from "./travas";
import type { TipoMensagem } from "@/generated/prisma/enums";

/**
 * O corpo que a Meta manda pro webhook, traduzido pro que o CRM entende.
 * So mensagens do NUMERO configurado (META_PHONE_NUMBER_ID) entram; o resto
 * e ignorado de proposito (regra do VittaHub: um numero so).
 */

type Msg = {
  id: string;
  from: string;
  to?: string;
  timestamp: string;
  type: string;
  text?: { body?: string };
  image?: { id: string; mime_type?: string; caption?: string };
  audio?: { id: string; mime_type?: string };
  video?: { id: string; mime_type?: string; caption?: string };
  document?: { id: string; mime_type?: string; caption?: string; filename?: string };
  sticker?: { id: string; mime_type?: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  contacts?: { name?: { formatted_name?: string }; phones?: { phone?: string }[] }[];
  button?: { text?: string; payload?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  reaction?: { message_id?: string; emoji?: string };
  context?: { id?: string };
  referral?: { headline?: string; body?: string; source_id?: string; source_url?: string; source_type?: string; media_type?: string; image_url?: string; video_url?: string; thumbnail_url?: string; ctwa_clid?: string };
  errors?: { title?: string; message?: string }[];
  unsupported?: { type?: string };
};
type Status = { id: string; status: string; errors?: { title?: string; message?: string; code?: number }[] };
type Valor = {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id: string; profile?: { name?: string } }[];
  messages?: Msg[];
  /** smb_message_echoes: o que a equipe mandou pelo app do celular vem AQUI, nao em messages (lição do VittaHub) */
  message_echoes?: Msg[];
  statuses?: Status[];
};
export type CorpoWebhook = { object?: string; entry?: { changes?: { field?: string; value?: Valor }[] }[] };

const NAO_ENTREGUE: Record<string, string> = {
  album: "📷 O cliente mandou um álbum (várias fotos ou vídeos juntos), formato que a API oficial não entrega. As que chegarem soltas aparecem aqui embaixo; se faltar alguma, peça pra mandar uma por vez.",
  poll: "📊 O cliente mandou uma enquete, formato que a API oficial não entrega. Veja no WhatsApp Business do celular da clínica.",
  view_once: "👁️ O cliente mandou uma foto ou vídeo de visualização única, que só abre no celular. Se precisar guardar, peça pra mandar de novo como foto normal.",
  ephemeral: "⏳ O cliente mandou uma mensagem temporária, formato que a API oficial não entrega. Veja no celular da clínica antes que ela suma.",
  video_note: "🎥 O cliente mandou um vídeo redondo, formato que a API oficial não entrega. Veja no celular da clínica.",
  live_location: "📍 O cliente compartilhou a localização em tempo real, formato que a API oficial não entrega. Peça o endereço por escrito.",
};

async function midiaDe(obj: { id: string; mime_type?: string } | undefined) {
  if (!obj?.id) return null;
  const m = await wa.baixarMidia(obj.id);
  return m ? { buf: m.buf, mime: m.mime || obj.mime_type || "application/octet-stream" } : null;
}

async function traduzir(m: Msg, contatos: Valor["contacts"], eco: boolean): Promise<Entrada | null> {
  const waIdContato = eco ? (m.to ?? "") : m.from;
  if (!waIdContato) return null;
  const perfil = contatos?.find((c) => c.wa_id === waIdContato)?.profile?.name ?? null;
  const base: Entrada = {
    waIdContato,
    nomePerfil: eco ? null : perfil,
    waId: m.id,
    tipo: "TEXTO",
    quando: new Date(Number(m.timestamp) * 1000),
    respostaA: m.context?.id ?? null,
    eco,
    anuncio: m.referral ? await anuncioDoReferral(m.referral) : null,
  };
  const comMidia = async (tipo: TipoMensagem, obj: { id: string; mime_type?: string; caption?: string; filename?: string } | undefined, rotulo: string) => {
    const midia = await midiaDe(obj);
    if (!midia) return { ...base, tipo: "TEXTO" as TipoMensagem, texto: `${rotulo} (não consegui baixar o arquivo)` };
    return { ...base, tipo, texto: obj?.caption ?? null, midia: { ...midia, nome: obj?.filename ?? null }, arquivoNome: obj?.filename ?? null };
  };
  switch (m.type) {
    case "text":
      return { ...base, tipo: "TEXTO", texto: m.text?.body ?? "" };
    case "image":
      return comMidia("IMAGEM", m.image, "📷 Imagem");
    case "audio":
      return comMidia("AUDIO", m.audio, "🎤 Áudio");
    case "video":
      return comMidia("VIDEO", m.video, "🎥 Vídeo");
    case "document":
      return comMidia("DOCUMENTO", m.document, `📎 ${m.document?.filename ?? "Documento"}`);
    case "sticker":
      return comMidia("FIGURINHA", m.sticker, "🎭 Figurinha");
    case "location": {
      const l = m.location!;
      return { ...base, tipo: "LOCALIZACAO", texto: [l.name, l.address].filter(Boolean).join(" · ") || null, dados: { latitude: l.latitude, longitude: l.longitude } };
    }
    case "contacts": {
      const k = m.contacts?.[0];
      return { ...base, tipo: "CONTATO", texto: k?.name?.formatted_name ?? "Contato", dados: { telefones: (k?.phones ?? []).map((p) => p.phone).filter(Boolean) } };
    }
    case "button":
      return { ...base, tipo: "BOTAO", texto: m.button?.text ?? m.button?.payload ?? "" };
    case "interactive":
      return { ...base, tipo: "BOTAO", texto: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "" };
    case "reaction": {
      // reacao nao vira mensagem: marca a mensagem-alvo
      const alvo = m.reaction?.message_id;
      if (alvo) {
        const msg = await prisma.mensagem.findUnique({ where: { waId: alvo }, select: { id: true, conversaId: true } });
        if (msg) {
          const salvo = await prisma.mensagem.update({ where: { id: msg.id }, data: { reacaoCliente: m.reaction?.emoji || null }, select: { id: true, conversaId: true, reacaoCliente: true } });
          const c = await prisma.conversa.findUnique({ where: { id: msg.conversaId }, select: { responsavelId: true, setor: true } });
          emitir({ tipo: "mensagem-atualizada", conversaId: msg.conversaId, responsavelId: c?.responsavelId ?? null, setor: c?.setor ?? null, mensagem: salvo });
        }
      }
      return null;
    }
    case "request_welcome":
      return null; // a pessoa so abriu a conversa, ainda nao escreveu
    case "unsupported": {
      const sub = String(m.unsupported?.type ?? "").toLowerCase();
      const motivo = m.errors?.map((e) => e.title || e.message).filter(Boolean)[0];
      return { ...base, tipo: "NAO_SUPORTADA", texto: NAO_ENTREGUE[sub] ?? `📵 Mensagem que a API oficial não entrega${motivo ? ` (${motivo})` : ""}. Veja no WhatsApp Business do celular da clínica.` };
    }
    default:
      console.log(`[vittaconsult] tipo de mensagem desconhecido: ${m.type}`);
      return { ...base, tipo: "NAO_SUPORTADA", texto: `ℹ️ Mensagem de um tipo que o VittaConsult ainda não mostra (${m.type}). Veja no celular da clínica.` };
  }
}

/* Avisos que nao sao mensagem: a qualidade do numero, a conta, os alertas e os
   modelos. Assine esses campos no webhook do app da Meta (a tela WhatsApp lista). */
const AVISOS: Record<string, (v: Record<string, unknown>) => Promise<void>> = {
  phone_number_quality_update: avisoQualidade,
  account_update: avisoConta,
  account_alerts: avisoAlerta,
  message_template_status_update: avisoModelo,
};

const STATUS: Record<string, "ENVIADA" | "ENTREGUE" | "LIDA" | "FALHOU"> = { sent: "ENVIADA", delivered: "ENTREGUE", read: "LIDA", failed: "FALHOU" };

export async function processarWebhook(corpo: CorpoWebhook) {
  let recebidas = 0;
  for (const entry of corpo.entry ?? []) {
    for (const ch of entry.changes ?? []) {
      const v = ch.value;
      if (!v) continue;
      // 🛡️ avisos da Meta sobre o numero e a conta (travas contra banimento, lib/travas.ts)
      const aviso = AVISOS[ch.field ?? ""];
      if (aviso) {
        await aviso(v as unknown as Record<string, unknown>).catch((e) => console.error(`[vittaconsult] webhook ${ch.field}:`, String((e as Error).message).slice(0, 160)));
        continue;
      }
      const meu = wa.numeroId();
      if (meu && v.metadata?.phone_number_id && v.metadata.phone_number_id !== meu) continue; // outro numero: ignorado
      const eco = ch.field === "smb_message_echoes";
      for (const m of (eco ? (v.message_echoes ?? v.messages) : v.messages) ?? []) {
        try {
          const e = await traduzir(m, v.contacts, eco);
          if (e && (await receberMensagem(e))) recebidas++;
        } catch (err) {
          console.error("[vittaconsult] webhook mensagem:", String((err as Error).message).slice(0, 160));
        }
      }
      for (const st of v.statuses ?? []) {
        const s = STATUS[st.status];
        if (!s) continue;
        const erro = s === "FALHOU" ? wa.traduzirErroMeta({ code: st.errors?.[0]?.code, message: st.errors?.[0]?.title || st.errors?.[0]?.message }) : null;
        await atualizarStatus(st.id, s, erro).catch(() => {});
      }
    }
  }
  return recebidas;
}

/* 📣 O clique no anuncio "clique pro WhatsApp" (referral) so vem na PRIMEIRA
   mensagem depois do clique. A arte (image_url, ou a capa do video) e baixada
   NA HORA: o link da Meta expira em horas e a equipe precisa ver o que o
   cliente viu. */
async function anuncioDoReferral(r: NonNullable<Msg["referral"]>): Promise<Entrada["anuncio"]> {
  const foto = await baixarArte(r.image_url || r.thumbnail_url || null);
  return { id: r.source_id ?? null, titulo: r.headline ?? null, texto: r.body ?? null, url: r.source_url ?? null, tipo: r.media_type ?? r.source_type ?? null, ctwaClid: r.ctwa_clid ?? null, foto };
}
