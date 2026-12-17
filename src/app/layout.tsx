import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VittaHub Terapias e Consultas — Vittalis Saúde", template: "%s · VittaHub Terapias e Consultas" },
  description: "O CRM de WhatsApp do setor de Consultas e Terapias da Vittalis Saúde.",
  applicationName: "VittaHub Terapias e Consultas",
  icons: {
    icon: [
      { url: "/app/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/app/icone-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/app/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "VittaHub Terapias", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  // o chat e um app: a pagina nao da zoom com dois dedos (e o iPhone nao
  // aproxima a tela ao focar a caixa de escrever)
  maximumScale: 1,
};

/* Celular com o Chrome em "Site para computador" (licao do VittaGestão,
   12/12): o Chrome desenha a pagina com 980 px e encolhe tudo. Em tela de
   toque estreita com a pagina muito mais larga que o aparelho, amplia na
   mesma proporcao, antes da primeira pintura. */
const AJUSTE_CELULAR = `(function(){var d=document.documentElement;function medir(){try{d.style.zoom="";d.style.removeProperty("--zoom-celular");d.removeAttribute("data-zoom-celular");
var t=screen.width,l=window.innerWidth;if(t>0&&t<600&&l>t*1.5&&matchMedia("(pointer:coarse)").matches){var z=String(Math.round(l/t*100)/100);d.style.zoom=z;d.style.setProperty("--zoom-celular",z);d.setAttribute("data-zoom-celular","")}}catch(e){}}
medir();addEventListener("orientationchange",function(){setTimeout(medir,300)})})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // O tema escolhido chega no cookie: a pagina ja sai do servidor no tema certo.
  const tema = (await cookies()).get("vc_tema")?.value;
  return (
    <html lang="pt-BR" data-theme={tema === "light" || tema === "dark" ? tema : undefined}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: AJUSTE_CELULAR }} />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
