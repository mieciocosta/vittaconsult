"use client";

import { useActionState, useState, useTransition } from "react";
import { Avatar } from "@/components/ui";
import { avisar } from "@/components/ilha";
import { criarMembro, alternarAtivo, novaProvisoria, mudarCadastro, definirSenha, type EstadoEquipe } from "@/app/actions/equipe";
import BotaoEquipe from "@/app/painel/integracao/botao-equipe";

type Membro = { id: string; nome: string; email: string; emailVittamed?: string | null; importadoDe?: string | null; papel: string; setores: string[]; cor: string; ativo: boolean; senhaTrocada: boolean; conversas: number };
const PAPEIS: Record<string, string> = { MASTER: "Direção", GESTAO: "Gestão", SUPERVISAO: "Supervisão do setor", ATENDENTE: "Atendente" };
const CORES = ["#0a9ea8", "#5856d6", "#ff2d55", "#ff9500", "#34c759", "#007aff", "#af52de", "#a2845e"];

export default function Equipe({ euId, equipe, pontePronta = false }: { euId: string; equipe: Membro[]; pontePronta?: boolean }) {
  const [estado, acao, pendente] = useActionState<EstadoEquipe, FormData>(criarMembro, {});
  const [novo, setNovo] = useState(false);
  const [provisoria, setProvisoria] = useState<EstadoEquipe | null>(null);
  const [, iniciar] = useTransition();
  const [definindo, setDefinindo] = useState<string | null>(null); // id da conta com a caixa "Definir senha" aberta
  const [senhaNova, setSenhaNova] = useState("");
  const mostrar = provisoria ?? (estado.provisoria ? estado : null);

  return (
    <div className="space-y-5">
      {mostrar?.provisoria ? (
        <div className="cartao border-l-4 border-emerald-500 p-5">
          <p className="text-[15px] font-semibold text-carvao-900">✅ {mostrar.ok}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <code className="rounded-xl bg-preenche px-4 py-2 text-[20px] font-bold tracking-wide text-carvao-900">{mostrar.provisoria}</code>
            <button type="button" className="botao-secundario" onClick={() => { navigator.clipboard?.writeText(`VittaConsult\nEntrar: ${location.origin}/login\nE-mail: ${mostrar.email}\nSenha provisória: ${mostrar.provisoria}\n(no 1º acesso você cria a sua senha)`); avisar("Copiado pra mandar no WhatsApp"); }}>Copiar o acesso</button>
            <button type="button" className="botao-fantasma" onClick={() => setProvisoria(null)}>Fechar</button>
          </div>
          <p className="mt-2 text-[12px] text-carvao-500">Essa senha não fica guardada: fechou, não aparece mais. Se perder, gere outra.</p>
        </div>
      ) : null}

      <div className="cartao divide-y divide-separador overflow-hidden">
        {equipe.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${u.ativo ? "" : "opacity-50"}`}>
            <Avatar nome={u.nome} cor={u.cor} tamanho={40} />
            <div className="min-w-[180px] flex-1">
              <p className="text-[15px] font-semibold text-carvao-900">{u.nome} {u.id === euId ? <span className="text-[12px] font-normal text-carvao-400">(você)</span> : null} {u.importadoDe === "vittamed" ? <span className="ml-1 rounded-full bg-vitta-500/12 px-2 py-0.5 text-[11px] font-semibold text-vitta-700" title="Acesso criado a partir da equipe do VittaMed; entra com o CPF e a senha de lá">🩺 do VittaMed</span> : null}</p>
              <p className="text-[12px] text-carvao-500">{u.email} · {u.conversas} na carteira · {u.senhaTrocada ? "senha própria" : "⏳ ainda com a provisória"}</p>
              {/* a ficha abre logada no VittaMed pela conta de LÁ: quando o e-mail de lá é outro, a direção liga aqui (16/12) */}
              <label className="mt-1 flex items-center gap-1.5 text-[12px] text-carvao-500">
                <span className="shrink-0">🩺 Login no VittaMed (CPF ou e-mail):</span>
                <input
                  type="text" inputMode="email" defaultValue={u.emailVittamed ?? ""} placeholder="o CPF com que entra lá" disabled={!u.ativo}
                  data-testid={`email-vittamed-${u.id}`}
                  className="campo w-full max-w-[280px] px-2 py-1 text-[12px]"
                  onBlur={(e) => { const v = e.target.value.trim(); if (v === (u.emailVittamed ?? "")) return; iniciar(async () => { const r = await mudarCadastro(u.id, { emailVittamed: v }); if (r && "erro" in r && r.erro) { avisar(r.erro); return; } avisar(v ? `A ficha de ${u.nome.split(" ")[0]} abre logada com esse login` : "Volta a usar o e-mail daqui"); }); }}
                />
              </label>
            </div>
            <select
              value={u.papel}
              disabled={u.id === euId || !u.ativo}
              onChange={(e) => iniciar(async () => { await mudarCadastro(u.id, { papel: e.target.value as "ATENDENTE" }); avisar(`${u.nome.split(" ")[0]} agora é ${PAPEIS[e.target.value]}`); })}
              className="campo w-auto py-1.5 text-[13px]"
            >
              {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <div className="flex gap-1">
              {(["CONSULTAS", "TERAPIAS"] as const).map((s) => {
                const tem = u.setores.includes(s);
                return (
                  <button key={s} type="button" disabled={!u.ativo} onClick={() => iniciar(async () => { await mudarCadastro(u.id, { setores: (tem ? u.setores.filter((x) => x !== s) : [...u.setores, s]) as ("CONSULTAS" | "TERAPIAS")[] }); })} className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${tem ? "bg-botao text-white" : "bg-preenche text-carvao-600"}`}>
                    {s === "CONSULTAS" ? "Consultas" : "Terapias"}
                  </button>
                );
              })}
            </div>
            {/* 🔑 Definir senha: a direção digita a senha de qualquer conta, a própria inclusive (16/12); nunca passa pelo código */}
            {u.ativo ? (
              definindo === u.id ? (
                <form className="flex flex-wrap items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); const v = senhaNova; iniciar(async () => { const r = await definirSenha(u.id, v); if (r.erro) { avisar(r.erro); return; } avisar(r.ok ?? "Senha definida"); setDefinindo(null); setSenhaNova(""); }); }}>
                  <input type="password" autoComplete="new-password" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} placeholder="senha nova (8+)" className="campo w-[170px] px-2 py-1 text-[13px]" data-testid={`senha-nova-${u.id}`} autoFocus />
                  <button type="submit" className="botao-primario px-3 py-1 text-[13px]" disabled={senhaNova.length < 8}>Gravar</button>
                  <button type="button" className="botao-fantasma text-[13px]" onClick={() => { setDefinindo(null); setSenhaNova(""); }}>Cancelar</button>
                </form>
              ) : (
                <button type="button" onClick={() => { setDefinindo(u.id); setSenhaNova(""); }} className="botao-fantasma text-[13px]" data-testid={`definir-senha-${u.id}`}>🔑 Definir senha</button>
              )
            ) : null}
            {u.id !== euId ? (
              <div className="flex gap-1">
                {u.ativo ? <button type="button" onClick={() => iniciar(async () => setProvisoria(await novaProvisoria(u.id)))} className="botao-fantasma text-[13px]">Nova senha provisória</button> : null}
                <button type="button" onClick={() => iniciar(async () => { await alternarAtivo(u.id); avisar(u.ativo ? `${u.nome.split(" ")[0]} desligada do sistema` : `${u.nome.split(" ")[0]} religada`); })} className={`botao-fantasma text-[13px] ${u.ativo ? "text-rose-600" : "text-emerald-600"}`}>
                  {u.ativo ? "Desligar" : "Religar"}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {!novo ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setNovo(true)} className="botao-primario">＋ Adicionar alguém da equipe</button>
          {pontePronta ? <BotaoEquipe pronta compacto /> : null}
        </div>
      ) : (
        <form action={acao} className="cartao space-y-3 p-5">
          <h2 className="text-[17px] font-semibold text-carvao-900">Nova pessoa</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input name="nome" required className="campo" placeholder="Nome completo" />
            <input name="email" required className="campo" placeholder="nome (vira nome@vittalissaude.com.br)" />
            <select name="papel" defaultValue="ATENDENTE" className="campo">
              {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <div className="flex items-center gap-4 px-1 text-[14px] text-carvao-700">
              <label className="flex items-center gap-2"><input type="checkbox" name="setores" value="CONSULTAS" defaultChecked className="h-4 w-4 accent-vitta-500" /> Consultas</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="setores" value="TERAPIAS" defaultChecked className="h-4 w-4 accent-vitta-500" /> Terapias</label>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 px-1">
            <span className="text-[13px] text-carvao-500">Cor dela no sistema:</span>
            {CORES.map((c, i) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name="cor" value={c} defaultChecked={i === 0} className="peer sr-only" />
                <span className="block h-7 w-7 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-superficie peer-checked:ring-carvao-900" style={{ background: c }} />
              </label>
            ))}
          </div>
          {estado.erro ? <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700">{estado.erro}</p> : null}
          <div className="flex gap-2">
            <button type="submit" disabled={pendente} className="botao-primario">{pendente ? "Criando…" : "Criar o acesso"}</button>
            <button type="button" onClick={() => setNovo(false)} className="botao-secundario">Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
