import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "./prisma";
import { Papel } from "@/generated/prisma/enums";

/**
 * Alguem precisa conseguir ENTRAR num banco recem-criado: sem isso, um banco
 * novo sobe sem nenhum usuario e ninguem loga, nem a direcao.
 *
 * So cria quando nao existe NINGUEM. Nunca mexe em quem ja esta la (senha
 * trocada pela pessoa continua valendo). O resto da equipe a direcao cadastra
 * pela tela Equipe, cada uma com a sua senha provisoria.
 */
export async function garantirEquipeInicial() {
  if ((await prisma.usuario.count()) > 0) return 0;

  const senhaEmClaro = process.env.VITTACONSULT_SENHA_INICIAL || "vittalis123";
  if (!process.env.VITTACONSULT_SENHA_INICIAL) {
    console.warn("[vittaconsult] direção criada com a senha padrão do projeto. Defina VITTACONSULT_SENHA_INICIAL no Railway; a troca é obrigatória no 1º acesso.");
  }
  await prisma.usuario.create({
    data: {
      nome: "Miécio Costa",
      email: "miecio@vittalissaude.com.br",
      papel: Papel.MASTER,
      setores: ["CONSULTAS", "TERAPIAS"],
      cor: "#0F766E",
      senhaHash: await bcrypt.hash(senhaEmClaro, 10),
    },
  });
  console.log("[vittaconsult] conta da direção criada (banco estava sem ninguém)");
  return 1;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Conta criada aqui pelo NOME, ainda sem ligação com o VittaMed (ex.: a Danielle, cadastrada a
 * pedido do dono com o nome que ela tem no VittaHub): casa com a pessoa de lá quando o nome
 * daqui é o começo do nome de lá ("Danielle" ⊂ "Danielle Souza") e só UMA conta daqui serve.
 * Nunca a direção (MASTER), nunca quem já está ligado a alguém.
 */
export async function acharSemLigacaoPeloNome(nomeLa: string | null | undefined) {
  const la = semAcento(nomeLa ?? "").split(" ").filter(Boolean);
  if (!la.length) return null;
  const candidatas = await prisma.usuario.findMany({
    where: { emailVittamed: null, ativo: true, papel: { not: Papel.MASTER } },
    select: { id: true, nome: true, ativo: true, senhaTrocadaEm: true, emailVittamed: true, importadoDe: true, papel: true },
  });
  const servem = candidatas.filter((c) => {
    const aqui = semAcento(c.nome).split(" ").filter(Boolean);
    return aqui.length > 0 && aqui.length <= la.length && aqui.every((p, i) => p === la[i]);
  });
  return servem.length === 1 ? servem[0] : null;
}

/**
 * 👩‍💼 Conta da Danielle (16/12, ordem do dono: "criar o cadastro da Daniela que está no VittaHub
 * nesse novo sistema"). No VittaHub ela é a supervisora de Consultas e Terapias, com o e-mail
 * danielle@vittalissaude.com.br; aqui nasce igual: SUPERVISAO dos dois setores. Senha aleatória
 * (ninguém sabe): ela entra com o CPF e a senha do VittaMed (a conta se liga sozinha no 1º acesso,
 * pelo e-mail ou pelo nome) ou a direção define uma em Equipe → 🔑. Já existe (importada do
 * VittaMed ou criada pela tela) = só vira supervisora dos dois setores. Passada ÚNICA (flag).
 */
export async function garantirContaDanielle() {
  const FLAG = "seed_conta_danielle_2026-12-16";
  if (await prisma.configuracao.findUnique({ where: { chave: FLAG } })) return;
  const email = "danielle@vittalissaude.com.br";
  const existe =
    (await prisma.usuario.findFirst({ where: { email } })) ??
    (await prisma.usuario.findFirst({ where: { papel: { not: Papel.MASTER }, nome: { startsWith: "Daniel", mode: "insensitive" } } }));
  let feito: string;
  if (existe) {
    await prisma.usuario.update({ where: { id: existe.id }, data: { papel: Papel.SUPERVISAO, setores: ["CONSULTAS", "TERAPIAS"], ativo: true } });
    feito = "ja_existia";
  } else {
    await prisma.usuario.create({
      data: {
        nome: "Danielle", email, papel: Papel.SUPERVISAO, setores: ["CONSULTAS", "TERAPIAS"], cor: "#7c5cd6",
        senhaHash: await bcrypt.hash(randomBytes(24).toString("base64url"), 10), senhaTrocadaEm: new Date(),
      },
    });
    feito = "criada";
  }
  await prisma.configuracao.create({ data: { chave: FLAG, valor: { feito, quando: new Date().toISOString() } } });
  console.log(`[vittaconsult] conta da Danielle (supervisora de Consultas e Terapias): ${feito}`);
}
