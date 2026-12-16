"use server";

import { cabe } from "@/lib/limites";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { exigirSessao, senhasPadrao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { auditar } from "@/lib/auditoria";
import type { Papel, Setor } from "@/generated/prisma/enums";

export type EstadoEquipe = { erro?: string; ok?: string; provisoria?: string; nome?: string; email?: string };

const SILABAS = ["ba", "ca", "da", "fa", "ga", "la", "ma", "na", "pa", "ra", "sa", "ta", "va", "be", "de", "le", "me", "ne", "pe", "re", "se", "te", "ve", "bi", "di", "li", "mi", "ni", "pi", "ri", "si", "ti", "vi", "bo", "do", "lo", "mo", "no", "po", "ro", "so", "to", "vo", "lu", "mu", "nu", "ru", "tu"];
const PROIBIDAS = /fud|cu|pint|bost|merd|put|vadi|bich|vag/i;
/** Senha provisoria facil de ditar: Lame-Pito-482. Aparece UMA vez, so o hash fica. */
function sortearProvisoria() {
  for (let i = 0; i < 50; i++) {
    const p = () => {
      const s = SILABAS[Math.floor(Math.random() * SILABAS.length)] + SILABAS[Math.floor(Math.random() * SILABAS.length)];
      return s[0].toUpperCase() + s.slice(1);
    };
    const senha = `${p()}-${p()}-${100 + Math.floor(Math.random() * 900)}`;
    if (!PROIBIDAS.test(senha)) return senha;
  }
  return `Vitta-${Date.now().toString().slice(-6)}`;
}

async function direcao() {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) throw new Error("Só a direção mexe na equipe.");
  return s;
}

/** Cria a conta e devolve a senha provisoria (uma vez). Ja existe pelo e-mail = so avisa. */
export async function criarMembro(_a: EstadoEquipe, fd: FormData): Promise<EstadoEquipe> {
  const s = await direcao();
  const nome = cabe(fd.get("nome"), "nome");
  let email = cabe(fd.get("email"), "email").toLowerCase();
  const papel = String(fd.get("papel") ?? "ATENDENTE") as Papel;
  const setores = fd.getAll("setores").map(String).filter((x): x is Setor => x === "CONSULTAS" || x === "TERAPIAS");
  const cor = String(fd.get("cor") ?? "#0a9ea8");
  if (nome.length < 3) return { erro: "Escreva o nome completo." };
  if (!email) return { erro: "Falta o e-mail (ou só o nome antes do @)." };
  if (!email.includes("@")) email = `${email}@vittalissaude.com.br`;
  if (!/^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return { erro: "E-mail inválido." };
  if (!["MASTER", "GESTAO", "SUPERVISAO", "ATENDENTE"].includes(papel)) return { erro: "Papel inválido." };
  if (await prisma.usuario.findUnique({ where: { email } })) return { erro: "Já existe uma conta com esse e-mail." };
  const provisoria = sortearProvisoria();
  await prisma.usuario.create({ data: { nome, email, papel, setores, cor, senhaHash: await bcrypt.hash(provisoria, 10) } });
  await auditar(s.id, "criou_usuario", email.split("@")[0], { papel, setores });
  revalidatePath("/painel/equipe");
  return { ok: `${nome} entra com o e-mail ${email} e a senha provisória abaixo; no primeiro acesso cria a própria.`, provisoria, nome, email };
}

export async function alternarAtivo(id: string) {
  const s = await direcao();
  if (id === s.id) return;
  const u = await prisma.usuario.findUnique({ where: { id }, select: { ativo: true, papel: true } });
  if (!u) return;
  // desligar = inativa e senha aleatoria: ninguem entra com a antiga; nada e apagado
  await prisma.usuario.update({ where: { id }, data: u.ativo ? { ativo: false, senhaHash: await bcrypt.hash(crypto.randomUUID(), 10) } : { ativo: true } });
  await auditar(s.id, u.ativo ? "desativou_usuario" : "reativou_usuario", id);
  revalidatePath("/painel/equipe");
}

export async function novaProvisoria(id: string): Promise<EstadoEquipe> {
  const s = await direcao();
  const u = await prisma.usuario.findUnique({ where: { id }, select: { nome: true, email: true, ativo: true } });
  if (!u || !u.ativo) return { erro: "Conta não encontrada ou desligada." };
  const provisoria = sortearProvisoria();
  await prisma.usuario.update({ where: { id }, data: { senhaHash: await bcrypt.hash(provisoria, 10), senhaTrocadaEm: null } });
  await auditar(s.id, "senha_provisoria", id);
  return { ok: `Senha provisória nova pra ${u.nome}. A antiga deixou de valer agora.`, provisoria, nome: u.nome, email: u.email };
}

/** A direção DEFINE a senha de uma conta (a própria inclusive), digitando na tela (16/12, o dono: "atualiza para…"):
    nunca passa pelo código; 8+ caracteres, não a padrão; já vale como senha dela (sem a troca obrigatória). */
export async function definirSenha(id: string, senha: string): Promise<EstadoEquipe> {
  const s = await direcao();
  const u = await prisma.usuario.findUnique({ where: { id }, select: { nome: true, email: true, ativo: true } });
  if (!u || !u.ativo) return { erro: "Conta não encontrada ou desligada." };
  if (senha.length < 8 || senha.length > 64) return { erro: "A senha precisa ter de 8 a 64 caracteres." };
  if (senhasPadrao().some((p) => p.toLowerCase() === senha.toLowerCase())) return { erro: "Essa é a senha padrão da equipe. Escolha outra." };
  await prisma.usuario.update({ where: { id }, data: { senhaHash: await bcrypt.hash(senha, 10), senhaTrocadaEm: new Date() } });
  await auditar(s.id, "senha_definida", id);
  return { ok: `Senha de ${u.nome} definida. Já vale pra entrar com o e-mail ${u.email}${id === s.id ? " (ou com o seu CPF, se estiver ligado)" : ""}.` };
}

export async function mudarCadastro(id: string, dados: { papel?: Papel; setores?: Setor[]; emailVittamed?: string | null }) {
  if (dados.emailVittamed !== undefined) {
    // o login do VittaMed: CPF (guardado só com os dígitos) ou e-mail
    const bruto = String(dados.emailVittamed ?? "").trim().toLowerCase();
    const e = bruto.includes("@") ? bruto : bruto.replace(/\D/g, "");
    if (e && !bruto.includes("@") && e.length !== 11) return { erro: "O login do VittaMed é o CPF (11 dígitos) ou um e-mail." };
    if (e && bruto.includes("@") && !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e)) return { erro: "E-mail do VittaMed inválido." };
    dados = { ...dados, emailVittamed: e || null };
  }
  const s = await direcao();
  if (id === s.id && dados.papel && dados.papel !== "MASTER") return; // a direcao nao se rebaixa por engano
  await prisma.usuario.update({ where: { id }, data: dados });
  await auditar(s.id, "mudou_cadastro", id, { ...dados, emailVittamed: dados.emailVittamed === undefined ? undefined : !!dados.emailVittamed });
  revalidatePath("/painel/equipe");
  return {};
}
