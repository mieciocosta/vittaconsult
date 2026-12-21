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
    const { garantirEquipeInicial, garantirContaDanielle } = await import("@/lib/equipe");
    await garantirEquipeInicial();
    await garantirContaDanielle().catch((e) => console.error("[vittaconsult] conta da Danielle:", e instanceof Error ? e.message : e));
    // O conversor de audio (ffmpeg) tem de existir: sem ele nenhum audio
    // gravado sai pro WhatsApp. Confere uma vez, por tras.
    // 🧪 modo de teste (VITTACONSULT_DEMO=true): clientes ficticios e a Meta fingida
    const { demoLigado, semearDemo, iniciarLeadsDeTeste } = await import("@/lib/demo");
    const wa = await import("@/lib/whatsapp");
    const { envioLigado } = wa;
    if (demoLigado()) {
      await semearDemo();
      if (!envioLigado()) iniciarLeadsDeTeste();
    }
    // Ponte com o VittaMed (paciente, agenda, sessoes, planos): so le, de 10 em 10 min.
    // Sem VITTAMED_API_URL/INTEGRACAO_TOKEN nao roda; no modo de teste nasce uma
    // carteira FICTICIA ligada aos clientes de exemplo.
    const { iniciarSincronizacaoPeriodica } = await import("@/lib/sincronizar");
    const { pontePronta } = await import("@/lib/vittamed");
    if (pontePronta()) iniciarSincronizacaoPeriodica();
    else if (demoLigado()) {
      const { semearPacientesDemo } = await import("@/lib/demo-pacientes");
      await semearPacientesDemo();
    }
    // 📣 nomes e artes dos anuncios pela API da Meta (so com META_ADS_READ_TOKEN)
    const { iniciarAnuncios } = await import("@/lib/anuncios");
    iniciarAnuncios();
    // 🛡️ de 10 em 10 min pergunta à Meta a saúde do número (qualidade, LIMITED/BLOCKED): ruim = modelos pausam
    if (wa.credenciais()) {
      const { iniciarVigiaMeta } = await import("@/lib/travas");
      iniciarVigiaMeta();
    }
    const { prepararConversor } = await import("@/lib/audio");
    prepararConversor().then((e) => console.log(`[vittaconsult] conversor de áudio: ${e.ok ? "ok" : `FALHOU (${e.erro})`}`));
  } catch (erro) {
    console.error("[vittaconsult] falha ao preparar o banco:", erro);
  }
}
