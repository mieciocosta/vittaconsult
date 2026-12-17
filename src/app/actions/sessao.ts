"use server";

import bcrypt from "bcryptjs";
import { acharSemLigacaoPeloNome } from "@/lib/equipe";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { criarSessao, encerrarSessao, sessaoAtual, senhasPadrao } from "@/lib/auth";
import { auditar } from "@/lib/auditoria";
import { conferirAcesso, pontePronta, type ContaVittamed } from "@/lib/vittamed";

export type EstadoLogin = { erro?: string };

const DIRECAO_VITTAMED = /^(admin|master|dire[cç][aã]o)$/i;

/* Entrar pelo VittaMed (ordem do dono, 16/12: "ajusta esse login também pra
   ser por CPF e já bota a mesma senha"): o CPF (ou e-mail) e a senha são
   conferidos LÁ, pela ponte; aqui nada de senha é guardado. A conta daqui é
   achada pelo "Login no VittaMed" da Equipe (CPF só dígitos), senão pelo
   e-mail igual; a direção de lá (admin) ainda sem ligação casa com a única
   conta MASTER daqui sem ligação. Sem conta aqui, a porta não abre: a
   direção cria o acesso em Equipe. */
async function contaPeloVittamed(login: string, senha: string): Promise<{ id: string; senhaTrocadaEm: Date | null } | { erro: string }> {
  const r = await conferirAcesso(login, senha);
  if (!r.ok) {
    if (!r.configurado) return { erro: "A entrada pelo CPF usa a ponte com o VittaMed, que ainda não está configurada. Entre com o e-mail e a senha daqui." };
    if (/429/.test(r.erro)) return { erro: "Muitas tentativas. Tente de novo em alguns minutos." };
    if (/403/.test(r.erro)) return { erro: "O acesso desta conta no VittaMed está desligado." };
    if (/401/.test(r.erro)) {
      if (/token/i.test(r.erro)) return { erro: "A chave da ponte com o VittaMed não confere (INTEGRACAO_TOKEN diferente nos dois Railways)." };
      if (/"motivo":"conta"/.test(r.erro)) return { erro: "O VittaMed não achou conta com esse CPF. Confira em Usuários, no VittaMed, como o CPF está gravado, ou entre aqui com o e-mail." };
      if (/"motivo":"senha"/.test(r.erro)) return { erro: "O VittaMed achou a conta, mas a senha não confere com a de lá." };
      return { erro: "CPF ou senha inválidos no VittaMed. Digite o CPF exatamente como entra lá." };
    }
    if (/400/.test(r.erro)) return { erro: "O VittaMed não aceitou esse login: digite o CPF exatamente como entra lá." };
    return { erro: "Não consegui conferir no VittaMed agora. Tente de novo ou entre com o e-mail e a senha daqui." };
  }
  const la: ContaVittamed = r.dados.usuario;
  const cpf = la.cpf ?? (login.includes("@") ? null : login.replace(/\D/g, ""));
  const sel = { id: true, ativo: true, senhaTrocadaEm: true, emailVittamed: true } as const;
  let aqui = cpf ? await prisma.usuario.findFirst({ where: { emailVittamed: cpf }, select: sel }) : null;
  if (!aqui && la.email) aqui = await prisma.usuario.findFirst({ where: { OR: [{ emailVittamed: la.email.toLowerCase() }, { email: la.email.toLowerCase() }] }, select: sel });
  if (!aqui) aqui = await acharSemLigacaoPeloNome(la.nome);
  if (!aqui && DIRECAO_VITTAMED.test(la.perfil ?? "")) {
    const masters = await prisma.usuario.findMany({ where: { papel: "MASTER", ativo: true, emailVittamed: null }, select: sel });
    if (masters.length === 1) aqui = masters[0];
  }
  if (!aqui || !aqui.ativo) return { erro: "A senha do VittaMed confere, mas o seu acesso aqui ainda não existe: a direção cria em Equipe e liga o seu CPF em \"Login no VittaMed\"." };
  const liga = cpf ?? la.email?.toLowerCase() ?? null;
  if (liga && aqui.emailVittamed !== liga) await prisma.usuario.update({ where: { id: aqui.id }, data: { emailVittamed: liga } });
  return { id: aqui.id, senhaTrocadaEm: aqui.senhaTrocadaEm };
}

export async function entrar(_anterior: EstadoLogin, dados: FormData): Promise<EstadoLogin> {
  let email = String(dados.get("email") ?? "").trim().toLowerCase();
  const senha = String(dados.get("senha") ?? "");
  if (!email || !senha) return { erro: "Informe o CPF (ou e-mail) e a senha." };
  // CPF = só dígitos (com ou sem pontos), do jeito que a pessoa entra no VittaMed: lá o login confere o que está GRAVADO, então não exigimos "11 certinho"
  const digitos = email.replace(/\D/g, "");
  const pareceCpf = !email.includes("@") && /^[\d.\-\s/]+$/.test(email) && digitos.length >= 8 && digitos.length <= 14;
  if (pareceCpf) {
    const cpf = email.replace(/\D/g, "");
    // 1) a senha DAQUI, pra quem a direção ligou o CPF em Equipe
    const local = await prisma.usuario.findFirst({ where: { emailVittamed: cpf, ativo: true } });
    if (local && (await bcrypt.compare(senha, local.senhaHash))) {
      await criarSessao(local.id);
      await auditar(local.id, "login", undefined, { por: "cpf" });
      redirect(local.senhaTrocadaEm ? "/painel/conversas" : "/trocar-senha");
    }
    // 2) a MESMA senha do VittaMed, conferida lá
    const r = await contaPeloVittamed(cpf, senha);
    if ("erro" in r) {
      await auditar(null, "login_falhou", `cpf-${cpf.slice(-3)}`);
      await guardarUltimaEntrada(false, r.erro, cpf.length);
      return { erro: r.erro };
    }
    await guardarUltimaEntrada(true, null, cpf.length);
    await entrarPeloVittamed(r);
  }
  // Basta o nome antes do @: "miecio" vira miecio@vittalissaude.com.br.
  if (!email.includes("@") && /^[a-z0-9._-]+$/.test(email)) email = `${email}@vittalissaude.com.br`;

  const usuario = await prisma.usuario.findUnique({ where: { email } });
  // Mensagem unica de proposito: nao entregamos quais e-mails existem.
  if (!usuario || !usuario.ativo || !(await bcrypt.compare(senha, usuario.senhaHash))) {
    // a mesma senha do VittaMed vale tambem pelo e-mail (quando a conta de la tem esse e-mail)
    if (pontePronta()) {
      const r = await contaPeloVittamed(email, senha);
      if (!("erro" in r)) await entrarPeloVittamed(r);
    }
    await auditar(null, "login_falhou", email.split("@")[0]);
    return { erro: "E-mail ou senha inválidos." };
  }
  await criarSessao(usuario.id);
  await auditar(usuario.id, "login");
  redirect(usuario.senhaTrocadaEm ? "/painel/conversas" : "/trocar-senha");
}

/** A última entrada pelo CPF, pra direção ver na Integração o que o VittaMed respondeu (sem o CPF, só quantos dígitos). */
async function guardarUltimaEntrada(ok: boolean, motivo: string | null, digitos: number) {
  const valor = { quando: new Date().toISOString(), ok, motivo, digitos };
  await prisma.configuracao.upsert({ where: { chave: "ponte_login_ultima" }, create: { chave: "ponte_login_ultima", valor }, update: { valor } }).catch(() => null);
}

/** Entrou com a senha do VittaMed: a provisória daqui deixa de ser cobrada (a senha dela é a de lá). */
async function entrarPeloVittamed(r: { id: string; senhaTrocadaEm: Date | null }): Promise<never> {
  if (!r.senhaTrocadaEm) await prisma.usuario.update({ where: { id: r.id }, data: { senhaTrocadaEm: new Date() } });
  await criarSessao(r.id);
  await auditar(r.id, "login", undefined, { por: "vittamed" });
  redirect("/painel/conversas");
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
