import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { demoLigado } from "@/lib/demo";
import { envioLigado } from "@/lib/whatsapp";
import Inbox from "@/components/chat/inbox";

export const metadata = { title: "Conversas" };

export default async function PaginaConversas() {
  const s = await exigirSessao();
  return (
    <Suspense fallback={null}>
      <Inbox eu={{ id: s.id, nome: s.nome, papel: s.papel, setores: s.setores }} demo={demoLigado() && !envioLigado()} />
    </Suspense>
  );
}
