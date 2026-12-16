import { NextResponse } from "next/server";
import { assinaturaValida, verifyToken } from "@/lib/whatsapp";
import { processarWebhook, type CorpoWebhook } from "@/lib/webhook";

export const dynamic = "force-dynamic";

/** A Meta confere o endereco uma vez, com a frase combinada (META_VERIFY_TOKEN). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const modo = u.searchParams.get("hub.mode");
  const token = u.searchParams.get("hub.verify_token");
  const desafio = u.searchParams.get("hub.challenge");
  if (modo === "subscribe" && token && token === verifyToken() && desafio) return new Response(desafio, { status: 200 });
  return new Response("Forbidden", { status: 403 });
}

/**
 * Responde 200 na hora e processa depois: a Meta reenvia o que nao for
 * confirmado em poucos segundos, e baixar uma midia pode demorar.
 */
export async function POST(req: Request) {
  const bruto = await req.text();
  if (!assinaturaValida(bruto, req.headers.get("x-hub-signature-256"))) return new Response("Assinatura inválida", { status: 401 });
  let corpo: CorpoWebhook;
  try {
    corpo = JSON.parse(bruto);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  if (corpo.object !== "whatsapp_business_account") return NextResponse.json({ ok: true, ignorado: true });
  processarWebhook(corpo).catch((e) => console.error("[vittaconsult] webhook:", String(e?.message ?? e).slice(0, 200)));
  return NextResponse.json({ ok: true });
}
