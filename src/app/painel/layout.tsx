import { cookies } from "next/headers";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar, podeVerNumeros } from "@/lib/permissoes";
import { contarCaixas } from "@/lib/conversas";
import MenuLateral from "@/components/menu-lateral";
import Ilha from "@/components/ilha";

const ROTULO_PAPEL: Record<string, string> = { MASTER: "Direção", GESTAO: "Gestão", SUPERVISAO: "Supervisão", ATENDENTE: "Atendimento" };

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const s = await exigirSessao();
  const bruto = (await cookies()).get("vc_tema")?.value;
  const tema = bruto === "light" || bruto === "dark" ? bruto : "auto";
  const { naoLidas, leadsHoje } = await contarCaixas(s);
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Suspense fallback={null}>
        <MenuLateral nome={s.nome} papel={ROTULO_PAPEL[s.papel] ?? s.papel} administra={podeAdministrar(s.papel)} gestao={podeVerNumeros(s.papel)} tema={tema} naoLidas={naoLidas} leadsHoje={leadsHoje} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      <Ilha />
    </div>
  );
}
