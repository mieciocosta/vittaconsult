import { notFound } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { podeAdministrar } from "@/lib/permissoes";
import { TituloSecao } from "@/components/ui";
import * as wa from "@/lib/whatsapp";
import { demoLigado } from "@/lib/demo";
import { estadoConversor } from "@/lib/audio";
import { quantosOuvindo } from "@/lib/eventos";
import { prisma } from "@/lib/prisma";
import { diagnosticoAnuncios } from "@/lib/anuncios";
import { estadoTravas } from "@/lib/travas";
import { REGRAS_TEXTO, categoriaPermitida } from "@/lib/travas-regras";

export const metadata = { title: "WhatsApp" };
export const dynamic = "force-dynamic";

const QUALIDADE: Record<string, string> = { GREEN: "🟢 Alta", YELLOW: "🟡 Média", RED: "🔴 Baixa", UNKNOWN: "⚪ Sem avaliação" };

/** A tela da direcao: o que esta ligado, o que falta e como ligar. Nunca mostra token nenhum. */
export default async function PaginaConexao() {
  const s = await exigirSessao();
  if (!podeAdministrar(s.papel)) notFound();
  const falta = wa.oQueFalta();
  const numero = await wa.statusNumero().catch(() => null);
  const conv = estadoConversor();
  const [contatos, mensagens, modelos, ad, tr] = await Promise.all([prisma.contato.count(), prisma.mensagem.count(), wa.listarModelos().catch(() => []), diagnosticoAnuncios(), estadoTravas()]);
  const uteis = modelos.filter((m) => categoriaPermitida(m.categoria)).length;
  const podeEnviar = numero && !("erro" in numero) ? numero.health_status?.can_send_message : null;
  const base = process.env.APP_URL?.replace(/\/+$/, "") || "https://SEU-ENDERECO";
  const ok = wa.envioLigado();

  return (
    <main className="mx-auto w-full max-w-[900px] flex-1 px-4 pb-[calc(120px+env(safe-area-inset-bottom,0px))] pt-5 lg:px-7 lg:pb-12">
      <TituloSecao titulo="WhatsApp oficial" descricao="A conexão com a API oficial da Meta (Cloud API), dentro das políticas dela. Um número só." />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`cartao border-l-4 p-5 ${ok ? "border-emerald-500" : demoLigado() ? "border-roxo" : "border-amber-500"}`}>
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Envio</p>
          <p className="mt-1 text-[22px] font-bold text-carvao-900">{ok ? "Ligado" : demoLigado() ? "Modo de teste" : "Desligado"}</p>
          <p className="mt-1 text-[14px] text-carvao-500">
            {ok ? "As mensagens da equipe saem pelo número oficial." : demoLigado() ? "A Meta está simulada: clientes fictícios respondem sozinhos e nada sai pra WhatsApp nenhum. Pra ligar de verdade, preencha as variáveis abaixo no Railway." : "Nada sai até a API oficial estar configurada."}
          </p>
        </div>
        <div className="cartao p-5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Número</p>
          {numero && !("erro" in numero) ? (
            <>
              <p className="mt-1 text-[22px] font-bold text-carvao-900">{numero.display_phone_number ?? "—"}</p>
              <p className="mt-1 text-[14px] text-carvao-500">{numero.verified_name} · qualidade {QUALIDADE[numero.quality_rating ?? "UNKNOWN"] ?? numero.quality_rating} · {numero.messaging_limit_tier ?? ""}{podeEnviar ? ` · envio ${podeEnviar === "AVAILABLE" ? "liberado" : podeEnviar}` : ""}{numero.is_on_biz_app ? " · coexistência com o app" : ""}</p>
            </>
          ) : (
            <p className="mt-1 text-[14px] text-carvao-500">{numero && "erro" in numero ? numero.erro : "Sem credenciais: o número aparece aqui quando a API estiver configurada."}</p>
          )}
        </div>
        <div className="cartao p-5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Base</p>
          <p className="mt-1 text-[22px] font-bold text-carvao-900">{contatos} clientes</p>
          <p className="mt-1 text-[14px] text-carvao-500">{mensagens} mensagens · {quantosOuvindo()} telas ao vivo agora · {uteis} {uteis === 1 ? "modelo de utilidade aprovado" : "modelos de utilidade aprovados"}{modelos.length > uteis ? ` (${modelos.length - uteis} de marketing ${modelos.length - uteis === 1 ? "fica" : "ficam"} de fora)` : ""}</p>
        </div>
        <div className={`cartao border-l-4 p-5 ${conv.ok ? "border-emerald-500" : conv.ok === false ? "border-rose-500" : "border-carvao-300"}`}>
          <p className="text-[13px] font-semibold uppercase tracking-wide text-carvao-400">Conversor de áudio</p>
          <p className="mt-1 text-[22px] font-bold text-carvao-900">{conv.ok ? "Pronto" : conv.ok === false ? "Com problema" : "Conferindo…"}</p>
          <p className="mt-1 text-[14px] text-carvao-500">{conv.ok ? "Áudio gravado vira nota de voz (ogg/opus) antes de sair." : conv.erro ?? "O ffmpeg é testado no boot."}</p>
        </div>
      </div>

      {/* 🛡️ Travas contra banimento (as do VittaHub): sem botão de desligar */}
      <section className={`cartao mt-5 border-l-4 p-5 ${tr.saude.pausado ? "border-rose-500" : "border-emerald-500"}`} data-testid="travas">
        <h2 className="text-[17px] font-semibold text-carvao-900">🛡️ Proteção contra banimento</h2>
        <p className="mt-1 text-[14px] text-carvao-600">
          {tr.saude.pausado ? (
            <b className="text-rose-700">Modelos PAUSADOS: {tr.saude.motivo}. As respostas da equipe dentro das 24h continuam. Confira o Gerenciador do WhatsApp na Meta.</b>
          ) : (
            "Tudo liberado. Se a Meta baixar a qualidade do número ou restringir a conta, os modelos param sozinhos."
          )}
        </p>
        <div className="mt-3 grid gap-2 text-[13.5px] text-carvao-700 sm:grid-cols-2">
          <p>Modelos hoje: <b>{tr.contagens.dia}</b> de {tr.contagens.limiteDia} · na última hora: <b>{tr.contagens.hora}</b> de {tr.contagens.limiteHora}</p>
          <p>Horário de modelo agora: <b>{tr.horario ? "aberto" : "fechado"}</b> (seg a sáb, 8h às 19h)</p>
          <p>Pediram pra parar: <b>{tr.optOuts}</b> no total · {tr.optOuts7} em 7 dias</p>
          <p>Travas que seguraram envio em 7 dias: <b>{tr.bloqueios7}</b></p>
          {tr.saude.qualidade ? <p>Última qualidade informada pela Meta: <b>{QUALIDADE[tr.saude.qualidade] ?? tr.saude.qualidade}</b>{tr.saude.em ? ` · ${new Date(tr.saude.em).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })}` : ""}</p> : null}
          {tr.saude.alertas?.length ? <p>Último alerta da Meta: <b>{tr.saude.alertas[0].gravidade ?? ""} {tr.saude.alertas[0].descricao || tr.saude.alertas[0].tipo}</b></p> : null}
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-[13.5px] font-semibold text-carvao-800">As regras ({REGRAS_TEXTO.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-carvao-600">
            {REGRAS_TEXTO.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </details>
        {tr.bloqueios.length ? (
          <details className="mt-2">
            <summary className="cursor-pointer text-[13.5px] font-semibold text-carvao-800">Últimos envios segurados ({tr.bloqueios.length})</summary>
            <ul className="mt-2 space-y-1 text-[13px] text-carvao-600">
              {tr.bloqueios.map((b) => (
                <li key={b.id}>
                  <span className="text-carvao-400">{new Date(b.criadoEm).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span> · <b>{b.codigo}</b> · {b.motivo}{b.finalFone ? ` · final ${b.finalFone}` : ""}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <section className="cartao mt-5 p-5" data-testid="diag-anuncios">
        <h2 className="text-[17px] font-semibold text-carvao-900">📣 Anúncios</h2>
        <p className="mt-1 text-[14px] text-carvao-600">
          {ad.cliques24h} cliques em 24 h · {ad.cliques7d} em 7 dias · {ad.anuncios30d} anúncios diferentes em 30 dias · {ad.contatosComArte} clientes com a arte guardada · API de anúncios {ad.apiLigada ? "ligada" : "desligada"}
        </p>
        {!ad.apiLigada ? <p className="mt-2 text-[13px] text-carvao-500">Pra ver nome do anúncio, campanha e legenda, crie <code className="rounded bg-preenche px-1">META_ADS_READ_TOKEN</code> (token com ads_read na conta de anúncios) nas Variables do Railway. O clique já traz título e arte sem ele.</p> : null}
      </section>

      <section className="cartao mt-5 p-5">
        <h2 className="text-[17px] font-semibold text-carvao-900">Como ligar o número oficial</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-carvao-700">
          <li>No Gerenciador do WhatsApp (Meta for Developers), crie o app e adicione o número da equipe de consultas e terapias.</li>
          <li>No Railway, nas <b>Variables</b> do VittaConsult, preencha: <code className="rounded bg-preenche px-1">META_ACCESS_TOKEN</code> (token permanente do usuário do sistema), <code className="rounded bg-preenche px-1">META_PHONE_NUMBER_ID</code>, <code className="rounded bg-preenche px-1">META_WABA_ID</code>, <code className="rounded bg-preenche px-1">META_APP_SECRET</code>, <code className="rounded bg-preenche px-1">META_VERIFY_TOKEN</code> (uma frase que você inventa) e <code className="rounded bg-preenche px-1">WHATSAPP_PROVIDER=meta</code>.</li>
          <li>No app da Meta, em WhatsApp → Configuração, aponte o webhook pra <code className="break-all rounded bg-preenche px-1">{base}/api/webhook/whatsapp</code> com a mesma frase do META_VERIFY_TOKEN, e assine os campos <b>messages</b>, <b>smb_message_echoes</b> (coexistência com o app do celular) e os de proteção: <b>phone_number_quality_update</b>, <b>account_update</b>, <b>account_alerts</b> e <b>message_template_status_update</b>.</li>
          <li>Na Meta, crie os modelos sempre na categoria <b>Utilidade</b> (aviso de atendimento, sem preço nem promoção). Modelo de marketing não sai pelo VittaConsult.</li>
          <li>Os segredos ficam só no Railway: nunca no chat, nunca no código.</li>
        </ol>
        {falta.length ? (
          <p className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">
            Falta configurar: <b>{falta.join(", ")}</b>
          </p>
        ) : (
          <p className="mt-4 rounded-xl bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-800">Tudo preenchido. {wa.temAppSecret() ? "O webhook confere a assinatura da Meta." : ""}</p>
        )}
      </section>
    </main>
  );
}
