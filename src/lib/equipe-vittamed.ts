import bcrypt from "bcryptjs";
import { acharSemLigacaoPeloNome } from "./equipe";
import { randomBytes } from "node:crypto";
import { prisma } from "./prisma";
import { listarUsuarios, type UsuarioVittamed } from "./vittamed";

/**
 * 👥 A equipe do VittaMed vira acesso aqui (ordem do dono, 16/12: "traga pra
 * esse sistema os usuários, exceto profissionais"). O VittaMed já manda só
 * quem não é profissional de saúde. Cada pessoa:
 *   - é achada aqui pelo CPF (o "Login no VittaMed" da Equipe) ou pelo e-mail;
 *   - se não existe, nasce com o CPF ligado, papel pelo perfil de lá
 *     (admin → Gestão, coordenação → Supervisão, o resto → Atendente), os dois
 *     setores, senha aleatória (ela entra com o CPF e a senha do VittaMed; a
 *     direção pode Definir senha na Equipe) e `importadoDe = "vittamed"`;
 *   - se existe, só ganha o CPF que faltava: papel, setores e senha daqui
 *     ficam como a direção deixou;
 *   - desligada lá = desligada aqui (só quem foi importado); religada lá, religa.
 * Idempotente: roda a cada sincronização e pelo botão. Nunca apaga ninguém.
 */
export type ResumoEquipe = { ok: boolean; erro?: string; criados: number; ligados: number; desligados: number; religados: number; total: number; nomes: string[] };

const papelDe = (perfil: string | null): "GESTAO" | "SUPERVISAO" | "ATENDENTE" => {
  const p = (perfil ?? "").toLowerCase();
  if (/^(admin|master|dire)/.test(p)) return "GESTAO";
  if (/coorden|supervis/.test(p)) return "SUPERVISAO";
  return "ATENDENTE";
};

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** nome@vittalissaude.com.br sem repetir: "ana.silva", "ana.silva2"… (o e-mail de lá, quando existe, vem primeiro) */
async function emailLivre(u: UsuarioVittamed): Promise<string> {
  const deLa = (u.email ?? "").trim().toLowerCase();
  if (deLa.includes("@") && !(await prisma.usuario.findUnique({ where: { email: deLa }, select: { id: true } }))) return deLa;
  const partes = semAcento(u.nome).replace(/[^a-z\s]/g, " ").trim().split(/\s+/).filter(Boolean);
  const base = (partes.length > 1 ? `${partes[0]}.${partes[partes.length - 1]}` : partes[0] || "equipe").slice(0, 40);
  for (let n = 0; n < 50; n++) {
    const tent = `${base}${n ? n + 1 : ""}@vittalissaude.com.br`;
    if (!(await prisma.usuario.findUnique({ where: { email: tent }, select: { id: true } }))) return tent;
  }
  return `${base}.${randomBytes(2).toString("hex")}@vittalissaude.com.br`;
}

export async function importarEquipeDoVittamed(): Promise<ResumoEquipe> {
  const r = await listarUsuarios();
  const resumo: ResumoEquipe = { ok: false, criados: 0, ligados: 0, desligados: 0, religados: 0, total: 0, nomes: [] };
  if (!r.ok) {
    resumo.erro = "erro" in r ? r.erro : r.aviso;
    return resumo;
  }
  const itens = r.dados.itens ?? [];
  resumo.total = itens.length;
  for (const u of itens) {
    const cpf = (u.cpf ?? "").replace(/\D/g, "");
    const email = (u.email ?? "").trim().toLowerCase();
    const sel = { id: true, ativo: true, emailVittamed: true, importadoDe: true, papel: true } as const;
    let aqui = cpf ? await prisma.usuario.findFirst({ where: { emailVittamed: cpf }, select: sel }) : null;
    if (!aqui && email.includes("@")) aqui = await prisma.usuario.findFirst({ where: { OR: [{ email }, { emailVittamed: email }] }, select: sel });
    if (!aqui) aqui = await acharSemLigacaoPeloNome(u.nome);
    const liga = cpf || (email.includes("@") ? email : null);
    // a direção de lá (admin) sem ligação casa com a ÚNICA conta MASTER daqui ainda sem ligação (a mesma régua do login): nunca vira um acesso a mais
    if (!aqui && papelDe(u.perfil) === "GESTAO" && /^(admin|master|dire)/.test((u.perfil ?? "").toLowerCase())) {
      const masters = await prisma.usuario.findMany({ where: { papel: "MASTER", ativo: true, emailVittamed: null }, select: sel });
      if (masters.length === 1) aqui = masters[0];
    }
    if (aqui) {
      if (liga && aqui.emailVittamed !== liga) {
        await prisma.usuario.update({ where: { id: aqui.id }, data: { emailVittamed: liga } });
        resumo.ligados++;
      }
      // quem veio de lá acompanha o ativo/inativo de lá; quem a direção criou aqui, não
      if (aqui.importadoDe === "vittamed" && aqui.papel !== "MASTER" && aqui.ativo !== u.ativo) {
        await prisma.usuario.update({ where: { id: aqui.id }, data: { ativo: u.ativo } });
        if (u.ativo) resumo.religados++; else resumo.desligados++;
      }
      continue;
    }
    if (!u.ativo || !liga) continue; // desligado lá, ou sem CPF e sem e-mail: não dá pra ligar o acesso
    await prisma.usuario.create({
      data: {
        nome: u.nome.trim(), email: await emailLivre(u), papel: papelDe(u.perfil), setores: ["CONSULTAS", "TERAPIAS"],
        senhaHash: await bcrypt.hash(randomBytes(24).toString("base64url"), 10), senhaTrocadaEm: new Date(),
        emailVittamed: liga, importadoDe: "vittamed",
      },
    });
    resumo.criados++;
    resumo.nomes.push(u.nome.trim());
  }
  resumo.ok = true;
  return resumo;
}
