"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { avisar } from "@/components/ilha";
import { sincronizarAgora } from "@/app/actions/integracao";

export default function BotaoSincronizar({ pronta }: { pronta: boolean }) {
  const [pendente, comecar] = useTransition();
  const [ultimo, setUltimo] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div>
      <button
        type="button"
        disabled={!pronta || pendente}
        onClick={() =>
          comecar(async () => {
            const r = await sincronizarAgora();
            if ("erro" in r) {
              avisar(r.erro ?? "Não deu.", { erro: true });
              return;
            }
            const txt = r.ok ? `Sincronizado: ${r.pacientes} pacientes, ${r.atendimentos} atendimentos, ${r.planos} planos` : `Falhou: ${r.erro}`;
            setUltimo(txt);
            avisar(txt, { erro: !r.ok });
            router.refresh();
          })
        }
        className="botao-primario w-full disabled:opacity-50"
      >
        {pendente ? "Lendo o VittaMed…" : "🔄 Sincronizar agora"}
      </button>
      <p className="mt-2 text-[12px] text-carvao-500">{ultimo ?? (pronta ? "Lê profissionais, pacientes, atendimentos e planos." : "Disponível quando a ponte estiver configurada.")}</p>
    </div>
  );
}
