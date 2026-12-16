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
export const demoLigado = () => String(process.env.VITTACONSULT_DEMO ?? "").trim().toLowerCase() === "true";

const CLIENTES = [
  { waId: "5598900000001", nome: "Mariana Exemplo", abertura: "Boa tarde! Gostaria de saber o valor da consulta com neuropediatra para o meu filho de 4 anos.", setor: "CONSULTAS" },
  { waId: "5598900000002", nome: "Carlos Exemplo", abertura: "Olá, vocês fazem avaliação neuropsicológica? A escola pediu pra minha filha.", setor: "CONSULTAS" },
  { waId: "5598900000003", nome: "Juliana Exemplo", abertura: "Oi! Quero agendar fono pro meu bebê, ele tem 2 anos e fala pouco.", setor: "TERAPIAS" },
  { waId: "5598900000004", nome: null, abertura: "Boa noite, qual o valor do pacote de terapia ocupacional?", setor: "TERAPIAS" },
  { waId: "5598900000005", nome: "Patrícia Exemplo", abertura: "Bom dia, tem horário com pediatra essa semana?", setor: "CONSULTAS" },
];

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
      anuncio: i === 0 ? { id: "demo-anuncio", titulo: "Neuropediatra em São Luís", texto: "Avaliação completa do desenvolvimento do seu filho. Agende pelo WhatsApp.", url: null, ctwaClid: null } : null,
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
