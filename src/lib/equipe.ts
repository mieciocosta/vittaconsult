import bcrypt from "bcryptjs";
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
