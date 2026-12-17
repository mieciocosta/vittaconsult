"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { entrar, type EstadoLogin } from "@/app/actions/sessao";
import { LIMITE } from "@/lib/limites";
import { mascaraCpfOuEmail } from "@/lib/mascaras";
import { Icone } from "@/components/icones";

function Botao({ vazio }: { vazio: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="vc-vm-botao h-[52px] w-full text-[15.5px]" disabled={pending || vazio}>
      {pending ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          Entrando…
        </>
      ) : (
        <>Entrar no sistema <span aria-hidden>→</span></>
      )}
    </button>
  );
}

/* A entrada com os MESMOS campos, avisos e botões do VittaMed (16/12, o dono: "quero igual nas
   funções e botões"): CPF com a máscara, senha com o olho e o aviso do Caps Lock, "Entrar no
   sistema" só acende com os dois preenchidos e o botão de instalar o aplicativo. O e-mail continua
   aceito no mesmo campo (a direção ainda entra por ele quando a ponte com o VittaMed está fora). */
export default function FormularioLogin() {
  const [estado, acao] = useActionState<EstadoLogin, FormData>(entrar, {});
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [ver, setVer] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  return (
    <form action={acao} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-carvao-500">
          CPF
        </label>
        <div className="vc-campo-ico">
          <Icone nome="usuario" />
          <input
            id="email"
            name="email"
            type="text"
            inputMode="numeric"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            required
            value={usuario}
            onChange={(e) => setUsuario(mascaraCpfOuEmail(e.target.value))}
            maxLength={LIMITE.email}
            className="campo tracking-wide"
            placeholder="000.000.000-00"
          />
        </div>
      </div>

      <div>
        <label htmlFor="senha" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-carvao-500">
          Senha
        </label>
        <div className="vc-campo-ico">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
          <input
            id="senha"
            name="senha"
            type={ver ? "text" : "password"}
            autoComplete="current-password"
            maxLength={LIMITE.senha}
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") || false)}
            onBlur={() => setCapsLock(false)}
            className="campo pr-12"
            placeholder="Sua senha"
          />
          <button type="button" onClick={() => setVer((v) => !v)} className="vc-ico" aria-label={ver ? "Ocultar senha" : "Mostrar senha"} title={ver ? "Ocultar senha" : "Mostrar senha"}>
            <Icone nome={ver ? "olhoFechado" : "olho"} className="h-[18px] w-[18px]" />
          </button>
        </div>
        {capsLock ? <p className="mt-1.5 text-[12px] font-semibold text-amber-700">⇪ Caps Lock ligado: a senha diferencia maiúsculas.</p> : null}
      </div>

      {estado.erro ? (
        <p role="alert" className="vc-surge rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-600 ring-1 ring-inset ring-rose-200">
          {estado.erro}
        </p>
      ) : null}

      <Botao vazio={!usuario || !senha} />
    </form>
  );
}
