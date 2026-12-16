/**
 * 🎭 Máscaras de digitação (16/12, ordem do dono: "com máscara pra telefone,
 * CPF etc."). A pessoa digita só os números e a tela arruma; o que vai pro
 * servidor é o valor sem máscara (`soDigitos`). Módulo puro.
 */
export const soDigitos = (t: string) => String(t ?? "").replace(/\D/g, "");

/** 000.000.000-00 enquanto digita (até 11 dígitos). */
export function mascaraCPF(t: string) {
  const d = soDigitos(t).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** (98) 98888-0000 ou (98) 3222-0000; aceita +55 colado. */
export function mascaraTelefone(t: string) {
  let d = soDigitos(t);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Dinheiro do jeito do caixa: digita 150000 e vira 1.500,00 (os 2 últimos são centavos). */
export function mascaraDinheiro(t: string) {
  const d = soDigitos(t).replace(/^0+/, "").slice(0, 11);
  if (!d) return "";
  const n = Number(d) / 100;
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** CPF OU e-mail no mesmo campo (login do VittaMed): só número vira CPF mascarado; com letra fica como está. */
export function mascaraCpfOuEmail(t: string) {
  const v = String(t ?? "");
  return /[a-z@]/i.test(v) ? v.replace(/\s/g, "") : mascaraCPF(v);
}

export const MASCARAS = { cpf: mascaraCPF, telefone: mascaraTelefone, dinheiro: mascaraDinheiro, cpfOuEmail: mascaraCpfOuEmail } as const;
export type Mascara = keyof typeof MASCARAS;
