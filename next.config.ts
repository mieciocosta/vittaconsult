import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O ffmpeg-static aponta pra um binario no node_modules: se o Next
  // empacotasse o pacote, o caminho do binario sumiria no build.
  serverExternalPackages: ["ffmpeg-static"],
  // Anexo da equipe (audio, foto, video, PDF) sobe por Server Action/rota:
  // o WhatsApp aceita video e audio de ate 16 MB e documento de ate 100 MB.
  experimental: { serverActions: { bodySizeLimit: "32mb" } },
};

export default nextConfig;
