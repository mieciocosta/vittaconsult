import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "VittaHub Terapias e Consultas · Vittalis Saúde",
    short_name: "VittaHub Terapias",
    description: "O CRM de WhatsApp do setor de Consultas e Terapias.",
    lang: "pt-BR",
    start_url: "/painel/conversas?origem=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    icons: [
      { src: "/app/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/icone-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/app/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/app/icone-mono-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" },
    ],
  };
}
