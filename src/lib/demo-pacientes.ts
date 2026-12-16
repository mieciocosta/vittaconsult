import "server-only";
import { prisma } from "./prisma";
import { ORIGEM_DEMO } from "./sincronizar";
import { hojeISO } from "./datas";

/**
 * 🧪 Carteira FICTICIA do modo de teste, no lugar do que viria do VittaMed:
 * pacientes de exemplo ligados aos telefones dos clientes de exemplo (5598900000001...),
 * com agenda, sessoes e planos pra tela mostrar a faixa da familia, a lista de
 * pacientes e a Integracao sem a ponte ligada. Tudo com origem DEMO: varrer a
 * demonstracao nunca leva paciente de verdade junto (licao do VittaGestao).
 * Nomes com sobrenome "Exemplo" e telefones que nao existem.
 */
const somaDias = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const data = (s: string) => new Date(`${s}T00:00:00.000Z`);

export async function semearPacientesDemo() {
  if ((await prisma.paciente.count()) > 0) return 0;
  const hoje = hojeISO();
  const ano = Number(hoje.slice(0, 4));

  const profs = await Promise.all(
    [
      { externoId: 9001, nome: "Dra. Helena Exemplo", perfil: "neuropediatra", especialidades: ["Neuropediatria"], cor: "#5856d6" },
      { externoId: 9002, nome: "Fga. Lúcia Exemplo", perfil: "fonoaudiologa", especialidades: ["Fonoaudiologia"], cor: "#ff8a00" },
      { externoId: 9003, nome: "Psic. Renata Exemplo", perfil: "neuropsicologa", especialidades: ["Avaliação neuropsicológica"], cor: "#0a9ea8" },
    ].map((p) => prisma.profissional.upsert({ where: { externoId: p.externoId }, create: { ...p, ativo: true }, update: {} })),
  );
  const [neuro, fono, psico] = profs;

  const pacientes = [
    // Mariana (…0001): filho de 4 anos em acompanhamento com a neuropediatra, retorno marcado
    { externoId: 9101, nome: "Theo Exemplo", nascimento: `${ano - 4}-03-12`, sexo: "M", responsavel: "Mariana Exemplo", telefone: "5598900000001", bairro: "Cohama", classificacao: "em acompanhamento", profissionalId: neuro.id },
    // Juliana (…0003): bebe de 2 anos no pacote de fono, acabando
    { externoId: 9102, nome: "Davi Exemplo", nascimento: `${ano - 2}-07-25`, sexo: "M", responsavel: "Juliana Exemplo", telefone: "5598900000003", bairro: "Renascença", classificacao: "em acompanhamento", profissionalId: fono.id },
    // Carlos (…0002): filha com avaliacao neuropsicologica em andamento
    { externoId: 9103, nome: "Alice Exemplo", nascimento: `${ano - 8}-11-02`, sexo: "F", responsavel: "Carlos Exemplo", telefone: "5598900000002", bairro: "Turu", classificacao: "em avaliação", profissionalId: psico.id },
  ];
  const ids: Record<number, string> = {};
  for (const p of pacientes) {
    const r = await prisma.paciente.create({
      data: { ...p, nascimento: data(p.nascimento), origem: ORIGEM_DEMO, cidade: "São Luís", emAcompanhamento: true, ativo: true },
      select: { id: true, externoId: true },
    });
    ids[r.externoId!] = r.id;
  }

  const at = (externoId: number, pac: number, prof: string, dias: number, hora: string, tipo: string, nomeTipo: string, status: string, presenca: string | null, sessaoNumero: number | null, setor: string, esp: string) =>
    prisma.atendimento.create({
      data: { externoId, pacienteId: ids[pac], profissionalId: prof, dia: data(somaDias(hoje, dias)), hora, horaFim: null, tipo, nomeTipo, status, presenca, sessaoNumero, local: "clínica", setor, especialidade: esp },
    });
  await Promise.all([
    at(9201, 9101, neuro.id, -45, "09:00", "consulta", "Consulta", "finalizado", "presente", null, "consultas", "Neuropediatria"),
    at(9202, 9101, neuro.id, 6, "10:30", "retorno", "Retorno", "agendado", null, null, "consultas", "Neuropediatria"),
    ...[-28, -21, -14, -7].map((d, i) => at(9210 + i, 9102, fono.id, d, "15:00", "sessao", "Sessão", "finalizado", i === 2 ? "falta" : "presente", i + 5, "terapias", "Fonoaudiologia")),
    at(9214, 9102, fono.id, 1, "15:00", "sessao", "Sessão", "agendado", null, 9, "terapias", "Fonoaudiologia"),
    at(9220, 9103, psico.id, -10, "14:00", "avaliacao", "Avaliação neuropsicológica", "finalizado", "presente", 1, "consultas", "Avaliação neuropsicológica"),
    at(9221, 9103, psico.id, 3, "14:00", "avaliacao", "Avaliação neuropsicológica", "confirmado", null, 2, "consultas", "Avaliação neuropsicológica"),
  ]);
  await Promise.all([
    prisma.plano.create({ data: { externoId: 9301, pacienteId: ids[9102], profissionalId: fono.id, titulo: "Pacote de fonoaudiologia · 10 sessões", especialidade: "Fonoaudiologia", totalSessoes: 10, feitas: 8, restantes: 2, acabando: true, inicio: data(somaDias(hoje, -70)), fim: null, status: "ativo", local: "clínica" } }),
    prisma.plano.create({ data: { externoId: 9302, pacienteId: ids[9103], profissionalId: psico.id, titulo: "Avaliação neuropsicológica completa", especialidade: "Avaliação neuropsicológica", totalSessoes: 10, feitas: 1, restantes: 9, acabando: false, inicio: data(somaDias(hoje, -10)), fim: null, status: "ativo", local: "clínica" } }),
  ]);
  console.log("[vittaconsult] 🧪 modo de teste: carteira de exemplo criada (3 pacientes, 3 profissionais)");
  return pacientes.length;
}
