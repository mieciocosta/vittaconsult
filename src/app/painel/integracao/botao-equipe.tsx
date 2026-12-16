"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { avisar } from "@/components/ilha";
import { importarEquipeAgora } from "@/app/actions/integracao";

/** 👥 Trazer a equipe do VittaMed (quem não é profissional de saúde) como acesso daqui. */
export default function BotaoEquipe({ pronta, compacto = false }: { pronta: boolean; compacto?: boolean }) {
  const [pendente, comecar] = useTransition();
  const [ultimo, setUltimo] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div>
      <button
        type="button"
        disabled={!pronta || pendente}
        data-testid="trazer-equipe"
        onClick={() =>
          comecar(async () => {
            const r = await importarEquipeAgora();
            if ("erro" in r && !("total" in r)) { avisar(r.erro ?? "Não deu.", { erro: true }); return; }
            if (!r.ok) { avisar(`Não deu: ${r.erro}`, { erro: true }); setUltimo(`Não deu: ${r.erro}`); return; }
            const partes = [r.criados ? `${r.criados} ${r.criados === 1 ? "acesso novo" : "acessos novos"}` : null, r.ligados ? `${r.ligados} já existiam e ganharam o CPF` : null, r.desligados ? `${r.desligados} desligados` : null, r.religados ? `${r.religados} religados` : null].filter(Boolean);
            const txt = partes.length ? `Equipe do VittaMed: ${partes.join(", ")}${r.nomes.length ? ` (${r.nomes.join(", ")})` : ""}.` : `Equipe em dia: ${r.total} pessoas do VittaMed já têm acesso aqui.`;
            setUltimo(txt);
            avisar(txt);
            router.refresh();
          })
        }
        className={compacto ? "botao-secundario disabled:opacity-50" : "botao-primario w-full disabled:opacity-50"}
      >
        {pendente ? "Trazendo…" : compacto ? "Trazer do VittaMed" : "Trazer a equipe do VittaMed"}
      </button>
      {!compacto ? <p className="mt-2 text-[12px] text-carvao-500">{ultimo ?? (pronta ? "Recepção, coordenação, financeiro e administração, já ligados ao CPF pra entrar com a senha de lá. Profissionais de saúde ficam de fora." : "Disponível quando a ponte estiver configurada.")}</p> : null}
    </div>
  );
}
