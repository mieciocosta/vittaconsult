"use client";

import { useEffect, useState } from "react";

type PedidoInstalar = Event & { prompt: () => void; userChoice: Promise<{ outcome: string }> };

/* 📲 Instalar o VittaConsult no celular: o MESMO botão da entrada do VittaMed (16/12, o dono:
   "igual nas funções e botões"). Registra o service worker (sem ele o Chrome do Android não
   oferece "Instalar"), abre a janela de instalação do próprio aparelho e, se o navegador não
   oferecer, explica o caminho pelo menu. Já aberto como aplicativo, o botão some. */
export function BotaoInstalarApp() {
  const [pedido, setPedido] = useState<PedidoInstalar | null>(null);
  const [instalado, setInstalado] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const app = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    const ok = (e: Event) => { e.preventDefault(); setPedido(e as PedidoInstalar); };
    const feito = () => { setInstalado(true); setPedido(null); };
    // estado lido do aparelho logo depois de montar (no servidor não existe navigator)
    queueMicrotask(() => { setInstalado(!!app); setIos(/iphone|ipad|ipod/i.test(navigator.userAgent)); });
    window.addEventListener("beforeinstallprompt", ok);
    window.addEventListener("appinstalled", feito);
    return () => { window.removeEventListener("beforeinstallprompt", ok); window.removeEventListener("appinstalled", feito); };
  }, []);
  if (instalado) return null;
  async function instalar() {
    if (!pedido) { setAjuda((a) => !a); return; }
    pedido.prompt();
    const r = await pedido.userChoice.catch(() => null);
    if (r?.outcome === "accepted") setInstalado(true); else setPedido(null);
  }
  return (
    <div id="instalar-app" className="mt-4">
      <button type="button" onClick={instalar} className="vc-instalar flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold">
        📲 Instalar o aplicativo VittaHub Terapias e Consultas
      </button>
      {ajuda ? (
        <div className="vc-instalar-ajuda mt-2 rounded-xl p-3 text-[12.5px] leading-relaxed">
          {ios ? (
            <>No iPhone, abra pelo <b>Safari</b>, toque em <b>Compartilhar</b> (o quadrado com a seta) e em <b>Adicionar à Tela de Início</b>.</>
          ) : (
            <>
              <b>No Android:</b>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                <li>Abra este endereço no <b>Google Chrome</b> (não pelo navegador do WhatsApp ou do Instagram: toque em ⋮ e em “Abrir no Chrome”).</li>
                <li>Toque nos <b>três pontinhos ⋮</b> no canto de cima.</li>
                <li>Toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b> → <b>Instalar</b>).</li>
              </ol>
              <p className="mt-1.5 opacity-75">No <b>Samsung Internet</b>: toque em ≡ → <b>Adicionar página a</b> → <b>Tela inicial</b>.</p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
