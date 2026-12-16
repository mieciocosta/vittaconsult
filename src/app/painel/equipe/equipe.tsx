"use client";

import { useActionState, useState, useTransition } from "react";
import { Avatar } from "@/components/ui";
import { avisar } from "@/components/ilha";
import { Campo } from "@/components/formulario";
import { criarMembro, alternarAtivo, novaProvisoria, mudarCadastro, definirSenha, type EstadoEquipe } from "@/app/actions/equipe";
import BotaoEquipe from "@/app/painel/integracao/botao-equipe";

type Membro = { id: string; nome: string; email: string; emailVittamed?: string | null; importadoDe?: string | null; papel: string; setores: string[]; cor: string; ativo: boolean; senhaTrocada: boolean; conversas: number };
const PAPEIS: Record<string, string> = { MASTER: "Direção", GESTAO: "Gestão", SUPERVISAO: "Supervisão do setor", ATENDENTE: "Atendente" };
const CORES = ["#0a9ea8", "#5856d6", "#ff2d55", "#ff9500", "#34c759", "#007aff", "#af52de", "#a2845e"];
const SETORES = [["CONSULTAS", "🩺 Consultas"], ["TERAPIAS", "🧩 Terapias"]] as const;

/** "Ana Clara Silva" → "ana.silva": o login sugerido pelo nome (a pessoa só confere). */
export function loginSugerido(nome: string) {
  const partes = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z\s]/g, " ").trim().split(/\s+/).filter((p) => p && !/^(d[aeo]s?|e)$/.test(p));
  if (!partes.length) return "";
  return partes.length === 1 ? partes[0] : `${partes[0]}.${partes[partes.length - 1]}`;
}

/**
 * 👥 Equipe (UX refeita em 16/12): cada pessoa é um CARTÃO em três linhas,
 * identidade, cadastro (papel, setores, login no VittaMed, cada um com
 * rótulo) e ações. Nada cabe espremido numa linha só; o que não cabe quebra.
 */
export default function Equipe({ euId, equipe, pontePronta = false }: { euId: string; equipe: Membro[]; pontePronta?: boolean }) {
  const [estado, acao, pendente] = useActionState<EstadoEquipe, FormData>(criarMembro, {});
  const [novo, setNovo] = useState(false);
  const [provisoria, setProvisoria] = useState<EstadoEquipe | null>(null);
  const [, iniciar] = useTransition();
  const [definindo, setDefinindo] = useState<string | null>(null); // id da conta com a caixa "Definir senha" aberta
  const [senhaNova, setSenhaNova] = useState("");
  const [nomeNovo, setNomeNovo] = useState("");
  const [loginNovo, setLoginNovo] = useState<string | null>(null); // null = segue a sugestão do nome
  const mostrar = provisoria ?? (estado.provisoria ? estado : null);
  const login = loginNovo ?? loginSugerido(nomeNovo);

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

      <div className="grid gap-3">
        {equipe.map((u) => {
          const eu = u.id === euId;
          const primeiro = u.nome.split(" ")[0];
          return (
            <div key={u.id} className={`cartao p-4 ${u.ativo ? "" : "opacity-60"}`} data-testid="pessoa">
              {/* 1) quem é */}
              <div className="flex items-start gap-3">
                <Avatar nome={u.nome} cor={u.cor} tamanho={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="min-w-0 break-words text-[16px] font-semibold leading-tight text-carvao-900">{u.nome}</p>
                    {eu ? <span className="shrink-0 rounded-full bg-preenche px-2 py-0.5 text-[11px] font-semibold text-carvao-500">você</span> : null}
                    {u.importadoDe === "vittamed" ? <span className="shrink-0 rounded-full bg-vitta-500/12 px-2 py-0.5 text-[11px] font-semibold text-vitta-700" title="Acesso criado a partir da equipe do VittaMed; entra com o CPF e a senha de lá">🩺 do VittaMed</span> : null}
                    {!u.ativo ? <span className="shrink-0 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700">desligada</span> : null}
                  </div>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-carvao-500">
                    <span className="min-w-0 break-all">{u.email}</span>
                    <span>💼 {u.conversas} na carteira</span>
                    <span className={u.senhaTrocada ? "" : "font-semibold text-amber-700"}>{u.senhaTrocada ? "🔒 senha própria" : "⏳ ainda com a senha provisória"}</span>
                  </p>
                </div>
              </div>

              {/* 2) o cadastro, cada coisa com rótulo e largura de verdade */}
              <div className="vc-grade mt-4">
                <Campo rotulo="Papel">
                  <select
                    value={u.papel}
                    disabled={eu || !u.ativo}
                    onChange={(e) => iniciar(async () => { await mudarCadastro(u.id, { papel: e.target.value as "ATENDENTE" }); avisar(`${primeiro} agora é ${PAPEIS[e.target.value]}`); })}
                    className="campo"
                    aria-label={`Papel de ${primeiro}`}
                  >
                    {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Campo>
                <Campo rotulo="Setores" dica="Toque pra ligar ou desligar">
                  <div className="flex flex-wrap gap-1.5">
                    {SETORES.map(([s, r]) => {
                      const tem = u.setores.includes(s);
                      return (
                        <button key={s} type="button" role="checkbox" aria-checked={tem} disabled={!u.ativo} onClick={() => iniciar(async () => { await mudarCadastro(u.id, { setores: (tem ? u.setores.filter((x) => x !== s) : [...u.setores, s]) as ("CONSULTAS" | "TERAPIAS")[] }); })} className={`vc-chip px-3 py-1.5 text-[13px] ${tem ? "sel" : ""}`}>
                          {r}
                        </button>
                      );
                    })}
                  </div>
                </Campo>
                {/* a ficha abre logada no VittaMed pela conta de LÁ: a direção liga aqui o CPF (ou e-mail) com que a pessoa entra lá (16/12) */}
                <Campo rotulo="🩺 Login no VittaMed" dica="O CPF (ou e-mail) com que entra lá. Vazio = o e-mail daqui." htmlFor={`vm-${u.id}`}>
                  <input
                    id={`vm-${u.id}`}
                    type="text" inputMode="email" defaultValue={u.emailVittamed ?? ""} placeholder="CPF como no VittaMed" disabled={!u.ativo}
                    data-testid={`email-vittamed-${u.id}`}
                    className="campo"
                    onBlur={(e) => { const v = e.target.value.trim(); if (v === (u.emailVittamed ?? "")) return; iniciar(async () => { const r = await mudarCadastro(u.id, { emailVittamed: v }); if (r && "erro" in r && r.erro) { avisar(r.erro); return; } avisar(v ? `A ficha de ${primeiro} abre logada com esse login` : "Volta a usar o e-mail daqui"); }); }}
                  />
                </Campo>
              </div>

              {/* 3) ações */}
              {u.ativo ? (
                <div className="vc-acoes mt-3 border-t border-separador pt-3">
                  {definindo === u.id ? (
                    <form className="vc-acoes" onSubmit={(e) => { e.preventDefault(); const v = senhaNova; iniciar(async () => { const r = await definirSenha(u.id, v); if (r.erro) { avisar(r.erro); return; } avisar(r.ok ?? "Senha definida"); setDefinindo(null); setSenhaNova(""); }); }}>
                      <input type="password" autoComplete="new-password" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} placeholder="Senha nova (8 ou mais)" className="campo w-[220px] max-w-full" data-testid={`senha-nova-${u.id}`} autoFocus aria-label={`Senha nova de ${primeiro}`} />
                      <button type="submit" className="botao-primario" disabled={senhaNova.length < 8}>Gravar</button>
                      <button type="button" className="botao-fantasma" onClick={() => { setDefinindo(null); setSenhaNova(""); }}>Cancelar</button>
                    </form>
                  ) : (
                    /* 🔑 Definir senha: a direção digita a senha de qualquer conta, a própria inclusive (16/12); nunca passa pelo código */
                    <button type="button" onClick={() => { setDefinindo(u.id); setSenhaNova(""); }} className="botao-secundario" data-testid={`definir-senha-${u.id}`}>🔑 Definir senha</button>
                  )}
                  {!eu ? <button type="button" onClick={() => iniciar(async () => setProvisoria(await novaProvisoria(u.id)))} className="botao-fantasma">Nova senha provisória</button> : null}
                  {!eu ? <button type="button" onClick={() => iniciar(async () => { await alternarAtivo(u.id); avisar(`${primeiro} desligada do sistema`); })} className="botao-fantasma text-rose-600">Desligar</button> : null}
                </div>
              ) : (
                <div className="vc-acoes mt-3 border-t border-separador pt-3">
                  <button type="button" onClick={() => iniciar(async () => { await alternarAtivo(u.id); avisar(`${primeiro} religada`); })} className="botao-secundario text-emerald-700">Religar</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!novo ? (
        <div className="vc-acoes">
          <button type="button" onClick={() => setNovo(true)} className="botao-primario">＋ Adicionar alguém da equipe</button>
          {pontePronta ? <BotaoEquipe pronta compacto /> : null}
        </div>
      ) : (
        <form action={acao} className="cartao space-y-4 p-5" data-testid="form-nova-pessoa">
          <div>
            <h2 className="text-[17px] font-semibold text-carvao-900">Nova pessoa</h2>
            <p className="text-[13px] text-carvao-500">Só o nome é digitado: o login nasce dele e o resto é toque.</p>
          </div>
          <div className="vc-grade">
            <Campo rotulo="Nome completo" htmlFor="np-nome">
              <input id="np-nome" name="nome" required className="campo" placeholder="Ana Clara Silva" value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} autoFocus />
            </Campo>
            <Campo rotulo="Login" htmlFor="np-email" dica={login ? `Entra como ${login}@vittalissaude.com.br` : "Nasce do nome; mude se quiser"}>
              <input id="np-email" name="email" required className="campo" placeholder="ana.silva" value={login} onChange={(e) => setLoginNovo(e.target.value)} />
            </Campo>
            <Campo rotulo="Papel" htmlFor="np-papel">
              <select id="np-papel" name="papel" defaultValue="ATENDENTE" className="campo">
                {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Setores" dica="Toque pra ligar ou desligar">
              <div className="flex flex-wrap gap-1.5">
                {SETORES.map(([s, r]) => (
                  <label key={s} className="cursor-pointer">
                    <input type="checkbox" name="setores" value={s} defaultChecked className="peer sr-only" />
                    <span className="vc-chip inline-block px-3 py-1.5 text-[13px]">{r}</span>
                  </label>
                ))}
              </div>
            </Campo>
          </div>
          <Campo rotulo="Cor dela no sistema" dica="É a cor do avatar e da bolinha nas conversas">
            <div className="flex flex-wrap items-center gap-2">
              {CORES.map((c, i) => (
                <label key={c} className="cursor-pointer">
                  <input type="radio" name="cor" value={c} defaultChecked={i === 0} className="peer sr-only" />
                  <span className="block h-8 w-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-superficie peer-checked:ring-carvao-900" style={{ background: c }} />
                </label>
              ))}
            </div>
          </Campo>
          {estado.erro ? <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700">{estado.erro}</p> : null}
          <div className="vc-acoes">
            <button type="submit" disabled={pendente} className="botao-primario">{pendente ? "Criando…" : "Criar o acesso"}</button>
            <button type="button" onClick={() => setNovo(false)} className="botao-secundario">Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
