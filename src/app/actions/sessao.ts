"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { criarSessao, encerrarSessao, sessaoAtual, senhasPadrao } from "@/lib/auth";
import { auditar } from "@/lib/auditoria";

export type EstadoLogin = { erro?: string };

export async function entrar(_anterior: EstadoLogin, dados: FormData): Promise<EstadoLogin> {
  let email = String(dados.get("email") ?? "").trim().toLowerCase();
  const senha = String(dados.get("senha") ?? "");
  if (!email || !senha) return { erro: "Informe e-mail e senha." };
  // Quem usa o VittaMed entra la com o CPF e tenta o mesmo aqui: o aviso diz
  // com todas as letras, sem revelar se o CPF existe.
  if (!email.includes("@") && /^[\d.\-\s/]+$/.test(email) && email.replace(/\D/g, "").length >= 11) {
    return { erro: "Aqui a entrada é pelo e-mail da Vittalis (nome@vittalissaude.com.br), não pelo CPF." };
  }
  // Basta o nome antes do @: "miecio" vira miecio@vittalissaude.com.br.
  if (!email.includes("@") && /^[a-z0-9._-]+$/.test(email)) email = `${email}@vittalissaude.com.br`;

  const usuario = await prisma.usuario.findUnique({ where: { email } });
  // Mensagem unica de proposito: nao entregamos quais e-mails existem.
  if (!usuario || !usuario.ativo || !(await bcrypt.compare(senha, usuario.senhaHash))) {
    await auditar(null, "login_falhou", email.split("@")[0]);
    return { erro: "E-mail ou senha inválidos." };
  }
  await criarSessao(usuario.id);
  await auditar(usuario.id, "login");
  redirect(usuario.senhaTrocadaEm ? "/painel/conversas" : "/trocar-senha");
}

export type EstadoSenha = { erro?: string };

/** Cada um cria a propria senha; a provisoria nunca serve como nova. */
export async function trocarSenha(_anterior: EstadoSenha, dados: FormData): Promise<EstadoSenha> {
  const sessao = await sessaoAtual();
  if (!sessao) redirect("/login");
  const atual = String(dados.get("atual") ?? "");
  const nova = String(dados.get("nova") ?? "");
  const confirma = String(dados.get("confirma") ?? "");

  const usuario = await prisma.usuario.findUnique({ where: { id: sessao!.id } });
  if (!usuario || !usuario.ativo) redirect("/login");
  if (!(await bcrypt.compare(atual, usuario!.senhaHash))) return { erro: "A senha atual não confere." };
  if (nova.length < 8) return { erro: "A senha nova precisa de pelo menos 8 caracteres." };
  if (nova !== confirma) return { erro: "A confirmação não bate com a senha nova." };
  if (nova === atual) return { erro: "A senha nova tem que ser diferente da atual." };
  if (senhasPadrao().some((p) => p.toLowerCase() === nova.toLowerCase())) return { erro: "Essa é a senha padrão da equipe. Crie uma só sua." };

  await prisma.usuario.update({ where: { id: usuario!.id }, data: { senhaHash: await bcrypt.hash(nova, 10), senhaTrocadaEm: new Date() } });
  await auditar(usuario!.id, "senha_trocada");
  await criarSessao(usuario!.id);
  redirect("/painel/conversas");
}

export async function sair() {
  const s = await sessaoAtual();
  if (s) await auditar(s.id, "logout");
  await encerrarSessao();
  redirect("/login");
}
