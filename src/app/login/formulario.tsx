"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { entrar, type EstadoLogin } from "@/app/actions/sessao";
import { LIMITE } from "@/lib/limites";
import { mascaraCpfOuEmail } from "@/lib/mascaras";

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="botao-primario w-full" disabled={pending}>
      {pending ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          Entrando…
        </>
      ) : (
        "Entrar"
      )}
    </button>
  );
}

export default function FormularioLogin() {
  const [estado, acao] = useActionState<EstadoLogin, FormData>(entrar, {});
  const [usuario, setUsuario] = useState("");
  // Digitou CPF (o costume do VittaMed): avisa na hora, antes de tentar.
  const pareceCpf = !usuario.includes("@") && /^[\d.\-\s/]+$/.test(usuario) && usuario.replace(/\D/g, "").length >= 8;

  return (
    <form action={acao} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-carvao-700">
          CPF ou e-mail
        </label>
        {/* type=text: o "email" do navegador barrava o envio com um balao em
            ingles quando a pessoa digitava o CPF ou so o nome. */}
        <input
          id="email"
          name="email"
          type="text"
          inputMode="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          value={usuario}
          onChange={(e) => setUsuario(mascaraCpfOuEmail(e.target.value))}
          maxLength={LIMITE.email}
          className="campo"
          placeholder="000.000.000-00 ou nome@vittalissaude.com.br"
          aria-describedby="dica-usuario"
        />
        <p id="dica-usuario" className={`mt-1.5 text-[12px] leading-snug ${pareceCpf ? "font-semibold text-vitta-600" : "text-carvao-400"}`}>
          {pareceCpf ? "Com o CPF, vale a mesma senha do VittaMed." : "O CPF e a senha do VittaMed, ou só o nome antes do @."}
        </p>
      </div>

      <div>
        <label htmlFor="senha" className="mb-1.5 block text-[13px] font-medium text-carvao-700">
          Senha
        </label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          maxLength={LIMITE.senha}
          required
          className="campo"
          placeholder="••••••••"
        />
      </div>

      {estado.erro ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-inset ring-rose-200"
        >
          {estado.erro}
        </p>
      ) : null}

      <Botao />

    </form>
  );
}
