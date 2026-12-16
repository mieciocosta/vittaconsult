import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { Papel, Setor } from "@/generated/prisma/enums";

const COOKIE = "vittaconsult_sessao";
const DURACAO_H = 16; // a sessao da equipe expira em 16h (regra do VittaHub)

function segredo() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET nao configurado");
  return new TextEncoder().encode(s);
}

/** O que vai no cookie: so quem e. Papel e setores vem SEMPRE do cadastro. */
type Token = { id: string };

/**
 * Quem esta usando, lido do BANCO a cada pedido.
 *
 * O cadastro manda, nao o token (licao do VittaHub, 24/09): quem muda de
 * papel ou de setor passa a ver o certo na hora, sem relogar, e conta
 * desativada perde o acesso no proximo clique.
 */
export type Sessao = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  setores: Setor[];
  cor: string;
};

export async function criarSessao(id: string) {
  const token = await new SignJWT({ id } satisfies Token)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURACAO_H}h`)
    .sign(segredo());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACAO_H * 3600,
  });
}

export async function encerrarSessao() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

async function idDoCookie(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, segredo());
    return typeof payload.id === "string" ? payload.id : null;
  } catch {
    return null;
  }
}

async function lerUsuario(id: string) {
  const { prisma } = await import("./prisma");
  return prisma.usuario.findUnique({
    where: { id },
    select: { id: true, nome: true, email: true, papel: true, setores: true, cor: true, ativo: true, senhaTrocadaEm: true },
  });
}

/** Quem tem cookie valido e conta ativa (pode estar com a senha provisoria). */
export async function sessaoAtual(): Promise<(Sessao & { senhaTrocada: boolean }) | null> {
  const id = await idDoCookie();
  if (!id) return null;
  const u = await lerUsuario(id);
  if (!u || !u.ativo) return null;
  return { id: u.id, nome: u.nome, email: u.email, papel: u.papel, setores: u.setores, cor: u.cor, senhaTrocada: !!u.senhaTrocadaEm };
}

/**
 * Toda pagina interna comeca aqui: devolve quem e, ou joga pro login.
 * Quem ainda esta com a senha provisoria cria a propria antes de ver
 * qualquer conversa de cliente.
 */
export async function exigirSessao(): Promise<Sessao> {
  const { redirect } = await import("next/navigation");
  const s = await sessaoAtual();
  if (!s) redirect("/login");
  if (!s!.senhaTrocada) redirect("/trocar-senha");
  return s!;
}

/** Pra rotas de API: a mesma conferencia, sem redirecionar. */
export async function sessaoLiberada(): Promise<Sessao | null> {
  const s = await sessaoAtual();
  return s && s.senhaTrocada ? s : null;
}

/** As senhas que a equipe inteira conhece: nunca valem como senha nova. */
export function senhasPadrao() {
  return ["vittalis123", process.env.VITTACONSULT_SENHA_INICIAL].filter((x): x is string => !!x);
}
