/**
 * 📏 Tamanho máximo de cada campo (16/12, ordem do dono: "não quero campo livre
 * pra estourar o caractere do banco"). Fonte ÚNICA: a tela põe `maxLength` com
 * estes números e o servidor corta/recusa com os MESMOS números (`cabe`), pra
 * tela velha em cache nem pedido feito à mão gravarem texto gigante.
 * Módulo puro: serve pro navegador e pro servidor.
 */
export const LIMITE = {
  nome: 80, // nome de pessoa (cliente, paciente, equipe)
  login: 60, // parte antes do @ ou e-mail
  email: 120,
  cpf: 14, // 000.000.000-00
  telefone: 16, // (98) 98888-0000
  senha: 64,
  busca: 80,
  servico: 80,
  profissional: 60,
  especialidade: 40,
  endereco: 160,
  valor: 14, // 999.999.999,99
  observacao: 200, // linha do cartão (o cartão corta em 200)
  recado: 300, // nota da transferência
  tituloResposta: 60,
  atalho: 24,
  textoResposta: 2000,
  mensagem: 4096, // limite do WhatsApp pra texto
  nota: 2000,
  variavelModelo: 60,
} as const;

export type CampoLimitado = keyof typeof LIMITE;

/** Texto limpo e cortado no limite do campo (o servidor sempre passa por aqui). */
export function cabe(texto: unknown, campo: CampoLimitado): string {
  return String(texto ?? "").trim().slice(0, LIMITE[campo]);
}

/** Passou do limite? (pra recusar com mensagem em vez de cortar calado, quando cortar muda o sentido) */
export function passou(texto: unknown, campo: CampoLimitado) {
  return String(texto ?? "").trim().length > LIMITE[campo];
}
