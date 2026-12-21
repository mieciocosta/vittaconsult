import "server-only";
import { prisma } from "./prisma";
import { receberMensagem, atualizarStatus } from "./conversas";
import type { TipoMensagem } from "@/generated/prisma/enums";

/**
 * 🧪 MODO DE TESTE (pedido do dono, 16/12: "deixa uma parte pra teste,
 * quero logar, conversar, mandar audio, tudo mockado").
 *
 * Com VITTACONSULT_DEMO=true e SEM a API oficial configurada, o VittaConsult
 * finge a Meta: a base ganha clientes FICTICIOS, cada mensagem enviada vira
 * "entregue" e "lida" sozinha, e um cliente simulado responde em segundos
 * (texto, e audio quando a equipe manda audio). Nada sai pra WhatsApp
 * nenhum. Com a API oficial configurada, o modo de teste NAO manda mais
 * nada sozinho (so a semente continua, se a base estiver vazia).
 */
import { demoLigado } from "./modo-teste";
export { demoLigado };

const CLIENTES = [
  { waId: "5598900000001", nome: "Mariana Exemplo", abertura: "Boa tarde! Gostaria de saber o valor da consulta com neuropediatra para o meu filho de 4 anos.", setor: "CONSULTAS" },
  { waId: "5598900000002", nome: "Carlos Exemplo", abertura: "Olá, vocês fazem avaliação neuropsicológica? A escola pediu pra minha filha.", setor: "CONSULTAS" },
  { waId: "5598900000003", nome: "Juliana Exemplo", abertura: "Oi! Quero agendar fono pro meu bebê, ele tem 2 anos e fala pouco.", setor: "TERAPIAS" },
  { waId: "5598900000004", nome: null, abertura: "Boa noite, qual o valor do pacote de terapia ocupacional?", setor: "TERAPIAS" },
  { waId: "5598900000005", nome: "Patrícia Exemplo", abertura: "Bom dia, tem horário com pediatra essa semana?", setor: "CONSULTAS" },
];

/* a "arte" do anuncio de exemplo: um cartaz desenhado em SVG (nenhuma foto de fora) */
const ARTE_DEMO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a9ea8"/><stop offset="1" stop-color="#083a3f"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><circle cx="470" cy="150" r="90" fill="#ffffff22"/><text x="40" y="250" font-family="sans-serif" font-size="54" font-weight="700" fill="#fff">Neuropediatra</text><text x="40" y="310" font-family="sans-serif" font-size="54" font-weight="700" fill="#fff">em São Luís</text><text x="40" y="380" font-family="sans-serif" font-size="26" fill="#d9f7f8">Avaliação completa do desenvolvimento</text><text x="40" y="420" font-family="sans-serif" font-size="26" fill="#d9f7f8">do seu filho. Agende pelo WhatsApp.</text><text x="40" y="540" font-family="sans-serif" font-size="22" font-weight="700" fill="#ffd166">VITTALIS SAÚDE · anúncio de EXEMPLO</text></svg>`;

const RESPOSTAS = [
  "Perfeito, obrigada! E qual seria o horário disponível?",
  "Entendi. Vocês atendem plano de saúde ou só particular?",
  "Ótimo! Pode ser na quinta de manhã?",
  "Vou conversar com meu esposo e já te retorno, tá?",
  "Muito obrigada pelo atendimento! 😊",
  "E o endereço da clínica, qual é?",
  "Tem desconto se eu fechar o pacote completo?",
  "Certo, pode me mandar a chave Pix então.",
];

export async function semearDemo() {
  if ((await prisma.contato.count()) > 0) return 0;
  let n = 0;
  for (const [i, c] of CLIENTES.entries()) {
    await receberMensagem({
      waIdContato: c.waId,
      nomePerfil: c.nome,
      waId: `demo.${c.waId}.${Date.now()}`,
      tipo: "TEXTO",
      texto: c.abertura,
      quando: new Date(Date.now() - (i + 1) * 23 * 60000),
      anuncio: i === 0 ? { id: "demo-anuncio", titulo: "Neuropediatra em São Luís", texto: "Avaliação completa do desenvolvimento do seu filho. Agende pelo WhatsApp.", url: null, tipo: "image", ctwaClid: null, foto: { buf: Buffer.from(ARTE_DEMO), mime: "image/svg+xml" } } : null,
    });
    n++;
  }
  console.log(`[vittaconsult] 🧪 modo de teste: ${n} conversas de exemplo criadas`);
  return n;
}

const relogios = new Set<ReturnType<typeof setTimeout>>();
type FnAsync = () => Promise<unknown> | void;
function agendar(ms: number, f: FnAsync) {
  const t = setTimeout(async () => {
    relogios.delete(t);
    try {
      await f();
    } catch (e) {
      console.warn("[vittaconsult] simulador:", String((e as Error).message).slice(0, 120));
    }
  }, ms);
  relogios.add(t);
}

let contador = 0;

/**
 * A equipe mandou algo: finge a Meta aceitando, entregue em 1,5 s, lida em
 * 4 s, e o cliente simulado responde em ~6 s. Audio da equipe volta como
 * audio do cliente (pra testar o tocador dos dois lados).
 */
export function simularEnvio(para: string, tipo: TipoMensagem, texto: string | null, midia?: { buf: Buffer; mime: string } | null) {
  const waId = `demo.saida.${Date.now()}.${++contador}`;
  agendar(1500, () => atualizarStatus(waId, "ENTREGUE"));
  agendar(4000, () => atualizarStatus(waId, "LIDA"));
  agendar(6000 + Math.random() * 3000, async () => {
    const t = new Date();
    if (tipo === "AUDIO" && midia) {
      await receberMensagem({ waIdContato: para, waId: `demo.entrada.${t.getTime()}.${++contador}`, tipo: "AUDIO", midia, quando: t });
      return;
    }
    const pergunta = /\?/.test(texto ?? "");
    const resposta = pergunta ? ["Sim, pode ser!", "Pode sim. Qual o melhor horário pra vocês?", "Acho que sim, vou confirmar e te aviso."][contador % 3] : RESPOSTAS[contador % RESPOSTAS.length];
    await receberMensagem({ waIdContato: para, waId: `demo.entrada.${t.getTime()}.${++contador}`, tipo: "TEXTO", texto: resposta, quando: t });
  });
  return { ok: true as const, waId, waIdContato: para };
}

/** Um lead novo chega sozinho (pra ver a fila mexer): a cada ~4 min, no maximo 1 por vez. */
let leadRelogio: ReturnType<typeof setTimeout> | null = null;
export function iniciarLeadsDeTeste() {
  if (leadRelogio) return;
  const NOMES = ["Fernanda Exemplo", "Roberto Exemplo", null, "Aline Exemplo", "Thiago Exemplo"];
  const TEXTOS = ["Oi, quanto custa a consulta com dermatologista?", "Boa tarde, preciso de psicóloga infantil, vocês têm?", "Olá! Vi o anúncio de vocês. Como funciona a terapia ABA?", "Bom dia, quero marcar fisioterapia pra minha mãe."];
  let n = 0;
  const tique = () => {
    leadRelogio = setTimeout(async () => {
      if (!demoLigado()) return; // o teste foi encerrado: nenhum lead fictício a mais
      try {
        n++;
        const waId = `559890001${String(1000 + n).slice(-4)}`;
        await receberMensagem({ waIdContato: waId, nomePerfil: NOMES[n % NOMES.length], waId: `demo.lead.${Date.now()}.${n}`, tipo: "TEXTO", texto: TEXTOS[n % TEXTOS.length] });
      } catch (e) {
        console.warn("[vittaconsult] lead de teste:", String((e as Error).message).slice(0, 100));
      }
      tique();
    }, 4 * 60000);
  };
  tique();
}

/* ─── 🧹 Fim do teste (21/12, ordem do dono: "apaga as conversas de teste, os
   clientes fakes, tudo aquilo que for marcado; deixa tudo limpo") ──────────
   O que é de TESTE tem marca, então nada de verdade vai junto:
     · cliente com mensagem de id "demo." (semente, lead de 4 em 4 min e as
       respostas fingidas) ou um dos 5 números fictícios da semente;
     · paciente com origem DEMO (atendimentos e planos vão junto);
     · profissional fictício da semente (9001 a 9003, nome "… Exemplo");
     · o anúncio de exemplo ("demo-anuncio").
   Some junto tudo que pendurava neles (conversas, mensagens, cliques de anúncio
   e os arquivos: fotos, áudios, PDFs e a arte). A Auditoria fica: é o histórico
   da direção, e ela só guarda ids e nomes de ação. Uma passada só (flag), e com
   o teste encerrado o modo de teste nunca mais semeia nada. */
const SEMENTE = CLIENTES.map((c) => c.waId);

export async function limparDadosDeTeste() {
  const marcados = await prisma.mensagem.findMany({ where: { waId: { startsWith: "demo." } }, select: { conversa: { select: { contatoId: true } } } });
  const porNumero = await prisma.contato.findMany({ where: { waId: { in: SEMENTE } }, select: { id: true } });
  const contatoIds = [...new Set([...marcados.map((m) => m.conversa.contatoId), ...porNumero.map((c) => c.id)])];
  const contatos = contatoIds.length ? await prisma.contato.findMany({ where: { id: { in: contatoIds } }, select: { id: true, anuncioFotoId: true } }) : [];
  const deMensagem = contatoIds.length
    ? await prisma.mensagem.findMany({ where: { conversa: { contatoId: { in: contatoIds } }, midiaId: { not: null } }, select: { midiaId: true } })
    : [];
  const midiaIds = [...new Set([...deMensagem.map((m) => m.midiaId!), ...contatos.map((c) => c.anuncioFotoId).filter((x): x is string => !!x)])];
  const derivadas = midiaIds.length ? await prisma.midia.findMany({ where: { derivadaDe: { in: midiaIds } }, select: { id: true } }) : [];
  const todasMidias = [...midiaIds, ...derivadas.map((d) => d.id)];

  const r = await prisma.$transaction(async (tx) => {
    const conversas = contatoIds.length ? await tx.conversa.count({ where: { contatoId: { in: contatoIds } } }) : 0;
    const mensagens = contatoIds.length ? await tx.mensagem.count({ where: { conversa: { contatoId: { in: contatoIds } } } }) : 0;
    const c = contatoIds.length ? await tx.contato.deleteMany({ where: { id: { in: contatoIds } } }) : { count: 0 };
    const m = todasMidias.length ? await tx.midia.deleteMany({ where: { id: { in: todasMidias } } }) : { count: 0 };
    const a = await tx.anuncio.deleteMany({ where: { adId: "demo-anuncio" } });
    const p = await tx.paciente.deleteMany({ where: { origem: "DEMO" } });
    const pr = await tx.profissional.deleteMany({ where: { externoId: { in: [9001, 9002, 9003] }, nome: { endsWith: "Exemplo" } } });
    return { clientes: c.count, conversas, mensagens, arquivos: m.count, anuncios: a.count, pacientes: p.count, profissionais: pr.count };
  });
  return r;
}

