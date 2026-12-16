/**
 * Roda uma vez, no boot do servidor: garante o schema (migracao idempotente)
 * e a conta da direcao num banco novo. Erro aqui NAO derruba o servidor:
 * melhor subir e mostrar o erro do que ficar em crash loop no Railway.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) {
    console.warn("[vittaconsult] DATABASE_URL ausente — pulando migração no boot.");
    return;
  }
  try {
    const { migrar } = await import("@/lib/migrar");
    await migrar();
    console.log("[vittaconsult] schema verificado");
    const { garantirEquipeInicial } = await import("@/lib/equipe");
    await garantirEquipeInicial();
    // O conversor de audio (ffmpeg) tem de existir: sem ele nenhum audio
    // gravado sai pro WhatsApp. Confere uma vez, por tras.
    // 🧪 modo de teste (VITTACONSULT_DEMO=true): clientes ficticios e a Meta fingida
    const { demoLigado, semearDemo, iniciarLeadsDeTeste } = await import("@/lib/demo");
    const { envioLigado } = await import("@/lib/whatsapp");
    if (demoLigado()) {
      await semearDemo();
      if (!envioLigado()) iniciarLeadsDeTeste();
    }
    const { prepararConversor } = await import("@/lib/audio");
    prepararConversor().then((e) => console.log(`[vittaconsult] conversor de áudio: ${e.ok ? "ok" : `FALHOU (${e.erro})`}`));
  } catch (erro) {
    console.error("[vittaconsult] falha ao preparar o banco:", erro);
  }
}
