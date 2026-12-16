"use server";

import { revalidatePath } from "next/cache";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { auditar } from "@/lib/auditoria";
import { sincronizarComVittamed, type ResumoSincronizacao } from "@/lib/sincronizar";
import { importarEquipeDoVittamed, type ResumoEquipe } from "@/lib/equipe-vittamed";
import { pontePronta } from "@/lib/vittamed";

/** O botao "Sincronizar agora" da tela Integracao: so a direcao, so com a ponte configurada. */
export async function sincronizarAgora(): Promise<ResumoSincronizacao | { erro: string }> {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) return { erro: "Só a direção sincroniza." };
  if (!pontePronta()) return { erro: "A ponte com o VittaMed ainda não está configurada." };
  const r = await sincronizarComVittamed();
  await auditar(s.id, "sincronizou_vittamed", null, { ok: r.ok, pacientes: r.pacientes, atendimentos: r.atendimentos, planos: r.planos });
  revalidatePath("/painel/integracao");
  revalidatePath("/painel/pacientes");
  return r;
}

/** 👥 Trazer a equipe do VittaMed agora (só a direção). */
export async function importarEquipeAgora(): Promise<ResumoEquipe | { erro: string }> {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) return { erro: "Só a direção traz a equipe." };
  if (!pontePronta()) return { erro: "A ponte com o VittaMed ainda não está configurada." };
  const r = await importarEquipeDoVittamed();
  await auditar(s.id, "importou_equipe_vittamed", null, { ok: r.ok, criados: r.criados, ligados: r.ligados, desligados: r.desligados, total: r.total });
  revalidatePath("/painel/equipe");
  revalidatePath("/painel/integracao");
  return r;
}
