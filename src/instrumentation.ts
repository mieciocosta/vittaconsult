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
    // 🧹 fim do teste (21/12, ordem do dono: "apaga os clientes fakes, deixa tudo limpo"):
    // uma passada só apaga o que tem marca de teste; achou algo, o modo de teste
    // fica encerrado de vez (nem semeia de novo, nem finge a Meta). Banco novo de
    // teste local não tem nada marcado e segue com o modo de teste normal.
    await encerrarTesteSeFor().catch((e) => console.error("[vittaconsult] limpeza do teste:", e instanceof Error ? e.message : e));
    // 🧪 modo de teste (VITTACONSULT_DEMO=true): clientes ficticios e a Meta fingida
    const { demoLigado, semearDemo, iniciarLeadsDeTeste } = await import("@/lib/demo");
    const wa = await import("@/lib/whatsapp");
    const { envioLigado } = wa;
    if (demoLigado()) {
      await semearDemo();
      if (!envioLigado()) iniciarLeadsDeTeste();
    }
    // Ponte com o VittaMed (paciente, agenda, sessoes, planos): so le, de 30 em 30 min (24/12, era 10).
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

async function encerrarTesteSeFor() {
  const { prisma } = await import("@/lib/prisma");
  const { encerrarModoTeste } = await import("@/lib/modo-teste");
  const cfg = (chave: string) => prisma.configuracao.findUnique({ where: { chave } });
  const grava = (chave: string, valor: object) => prisma.configuracao.upsert({ where: { chave }, create: { chave, valor }, update: { valor } });
  if (await cfg("modo_teste_encerrado")) {
    encerrarModoTeste();
    return;
  }
  const FLAG = "seed_limpeza_teste_2026-12-21";
  if (await cfg(FLAG)) return;
  const { limparDadosDeTeste } = await import("@/lib/demo");
  const r = await limparDadosDeTeste();
  await grava(FLAG, { ...r, em: new Date().toISOString() });
  if (r.clientes + r.pacientes + r.profissionais > 0) {
    await grava("modo_teste_encerrado", { em: new Date().toISOString() });
    encerrarModoTeste();
    const { auditar } = await import("@/lib/auditoria");
    await auditar(null, "limpou_dados_de_teste", null, r);
  }
  console.log(`[vittaconsult] 🧹 dados de teste: ${JSON.stringify(r)}`);
}

