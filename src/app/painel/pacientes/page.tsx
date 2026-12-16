import { exigirSessao } from "@/lib/auth";
import { auditar } from "@/lib/auditoria";
import { podeAdministrar } from "@/lib/permissoes";
import { TituloSecao } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { hojeISO } from "@/lib/datas";
import { idadeDe } from "@/lib/sincronizar";
import { pontePronta } from "@/lib/vittamed";
import { demoLigado } from "@/lib/demo";
import Link from "next/link";
import Pacientes, { type PacienteLista } from "./pacientes";

export const metadata = { title: "Pacientes" };
export const dynamic = "force-dynamic";

const somaDias = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const dia = (d: Date) => d.toISOString().slice(0, 10);

/**
 * A carteira que veio do VittaMed, pra equipe achar a conversa certa a partir
 * do paciente: nome, idade, profissional, proximo atendimento, plano e faltas.
 * Sem telefone na tela (a conversa e o caminho); sem nada clinico.
 */
export default async function PaginaPacientes() {
  const s = await exigirSessao();
  auditar(s.id, "abriu_pacientes").catch(() => {});
  const hoje = hojeISO();
  const ha60 = somaDias(hoje, -60);
  const pacientes = await prisma.paciente.findMany({
    where: { ativo: true },
    include: {
      profissional: { select: { nome: true } },
      planos: { where: { status: "ativo" }, orderBy: { inicio: "desc" }, take: 1 },
      atendimentos: { where: { dia: { gte: new Date(`${ha60}T00:00:00Z`) } }, orderBy: [{ dia: "asc" }, { hora: "asc" }], select: { dia: true, hora: true, nomeTipo: true, status: true, presenca: true } },
    },
    orderBy: { nome: "asc" },
    take: 2000,
  });
  // o telefone casa com a conversa pelos 8 ultimos digitos; a lista so leva o id da conversa
  const fins = [...new Set(pacientes.flatMap((p) => [p.telefone, p.telefonePaciente]).filter((t): t is string => !!t && t.length >= 8).map((t) => t.slice(-8)))];
  const conversas = fins.length
    ? await prisma.conversa.findMany({ where: { OR: fins.map((f) => ({ contato: { waId: { endsWith: f } } })) }, select: { id: true, contato: { select: { waId: true } } } })
    : [];
  const convPorFim = new Map(conversas.map((c) => [c.contato.waId.slice(-8), c.id]));

  const lista: PacienteLista[] = pacientes.map((p) => {
    const futuros = p.atendimentos.filter((a) => dia(a.dia) >= hoje && !["cancelado", "faltou", "finalizado"].includes(a.status));
    const prox = futuros[0] ?? null;
    const pl = p.planos[0] ?? null;
    const convId = convPorFim.get((p.telefone ?? "").slice(-8)) ?? convPorFim.get((p.telefonePaciente ?? "").slice(-8)) ?? null;
    return {
      id: p.id,
      nome: p.nome,
      idade: idadeDe(p.nascimento),
      responsavel: p.responsavel,
      profissional: p.profissional?.nome ?? null,
      classificacao: p.classificacao,
      bairro: p.bairro,
      proximo: prox ? { dia: dia(prox.dia), hora: prox.hora, nomeTipo: prox.nomeTipo } : null,
      plano: pl ? { titulo: pl.titulo, feitas: pl.feitas, total: pl.totalSessoes, restantes: pl.restantes, acabando: pl.acabando } : null,
      faltas: p.atendimentos.filter((a) => a.presenca === "falta").length,
      conversaId: convId,
      link: p.externoId ? `/api/ficha/${p.id}` : null,
    };
  });

  return (
    <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao
        titulo="Pacientes"
        descricao="A carteira que vem do VittaMed: quem está em acompanhamento, o próximo atendimento, o plano e as faltas. Daqui você abre a conversa certa."
        acao={podeAdministrar(s.papel) ? <Link href="/painel/integracao" className="botao-secundario">Integração</Link> : undefined}
      />
      {!pontePronta() && !lista.length ? (
        <div className="cartao p-6 text-[14px] text-carvao-600">
          <p className="font-semibold text-carvao-900">A ponte com o VittaMed ainda não foi ligada.</p>
          <p className="mt-1">{demoLigado() ? "No modo de teste a carteira fictícia nasce sozinha num banco novo." : "A direção configura em Integração; depois disso os pacientes aparecem aqui sozinhos, de 10 em 10 minutos."}</p>
        </div>
      ) : (
        <Pacientes lista={lista} hoje={hoje} />
      )}
    </main>
  );
}
