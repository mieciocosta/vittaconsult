/**
 * ✦ A marca VittaConsult (16/12, pedido do dono: "depois da logomarca tem
 * VittaConsult com uma fonte muito feia"). Letreiro em Manrope pesada,
 * entreletras apertado, "Vitta" na tinta e "Consult" em degradê turquesa,
 * com o fio "CONSULTAS & TERAPIAS" em versalete por baixo. Um lugar so pro
 * menu e pro login: trocou aqui, troca em todo canto.
 */
export default function Marca({ clara = false, tamanho = "md" }: { clara?: boolean; tamanho?: "sm" | "md" | "lg" }) {
  const t = tamanho === "lg" ? "text-[30px]" : tamanho === "sm" ? "text-[18px]" : "text-[22px]";
  return (
    <span className="inline-flex flex-col leading-none" data-testid="marca">
      <span className={`font-display font-extrabold tracking-[-0.045em] ${t}`}>
        <span className={clara ? "text-white" : "text-carvao-900"}>Vitta</span>
        <span className="vc-marca-grad">Consult</span>
      </span>
      <span className={`mt-1.5 text-[9.5px] font-semibold uppercase tracking-[0.22em] ${clara ? "text-white/60" : "text-carvao-400"}`}>Consultas &amp; Terapias</span>
    </span>
  );
}
