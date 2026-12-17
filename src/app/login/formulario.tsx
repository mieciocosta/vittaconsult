"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { entrar, type EstadoLogin } from "@/app/actions/sessao";
import { LIMITE } from "@/lib/limites";
import { mascaraCpfOuEmail } from "@/lib/mascaras";
import { Icone } from "@/components/icones";

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="vc-vm-botao h-[52px] w-full text-[15.5px]" disabled={pending}>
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

export default function FormularioLogin() {
  const [estado, acao] = useActionState<EstadoLogin, FormData>(entrar, {});
  const [usuario, setUsuario] = useState("");
  const [ver, setVer] = useState(false);
  // Digitou CPF (o costume do VittaMed): avisa na hora, antes de tentar.
  const pareceCpf = !usuario.includes("@") && /^[\d.\-\s/]+$/.test(usuario) && usuario.replace(/\D/g, "").length >= 8;

  return (
    <form action={acao} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.1em] text-carvao-600">
          CPF ou e-mail
        </label>
        {/* type=text: o "email" do navegador barrava o envio com um balao em
            ingles quando a pessoa digitava o CPF ou so o nome. */}
        <div className="vc-campo-ico">
          <Icone nome="usuario" />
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
        </div>
        <p id="dica-usuario" className={`mt-1.5 text-[12px] leading-snug ${pareceCpf ? "font-semibold text-vitta-600" : "text-carvao-400"}`}>
          {pareceCpf ? "Com o CPF, vale a mesma senha do VittaMed." : "O CPF e a senha do VittaMed, ou só o nome antes do @."}
        </p>
      </div>

      <div>
        <label htmlFor="senha" className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.1em] text-carvao-600">
          Senha
        </label>
        <div className="vc-campo-ico">
          <Icone nome="chave" />
          <input
            id="senha"
            name="senha"
            type={ver ? "text" : "password"}
            autoComplete="current-password"
            maxLength={LIMITE.senha}
            required
            className="campo pr-12"
            placeholder="Digite sua senha"
          />
          <button type="button" onClick={() => setVer((v) => !v)} className="vc-ico" aria-label={ver ? "Esconder a senha" : "Mostrar a senha"} title={ver ? "Esconder a senha" : "Mostrar a senha"}>
            <Icone nome={ver ? "olhoFechado" : "olho"} className="h-[17px] w-[17px]" />
          </button>
        </div>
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
