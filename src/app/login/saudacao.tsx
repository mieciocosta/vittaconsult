"use client";

import { useSyncExternalStore } from "react";

/* "Bom dia!" pela hora do APARELHO (o relógio do servidor é outro e daria aviso de hidratação) */
const nada = () => () => {};
const daHora = () => {
  const h = new Date().getHours();
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
};

export default function Saudacao() {
  const s = useSyncExternalStore(nada, daHora, () => "");
  return <p className="mt-6 min-h-[19px] text-[13px] font-semibold text-[#b8913a]">{s ? `${s}! ✦` : " "}</p>;
}
