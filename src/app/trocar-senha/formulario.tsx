"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { trocarSenha, type EstadoSenha } from "@/app/actions/sessao";

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="botao-primario w-full" disabled={pending}>
      {pending ? "Salvando…" : "Salvar minha senha"}
    </button>
  );
}

/** Forca da senha em palavras, sem regra chata de simbolo: tamanho e o que mais pesa. */
function forca(s: string) {
  if (!s) return null;
  const variedade = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(s)).length;
  const pontos = (s.length >= 8 ? 1 : 0) + (s.length >= 12 ? 1 : 0) + (s.length >= 16 ? 1 : 0) + (variedade >= 3 ? 1 : 0);
  return [
    { t: "Curta demais", cor: "bg-rose-500", w: "w-1/5" },
    { t: "Fraca", cor: "bg-amber-500", w: "w-2/5" },
    { t: "Boa", cor: "bg-vitta-500", w: "w-3/5" },
    { t: "Forte", cor: "bg-emerald-500", w: "w-4/5" },
    { t: "Excelente", cor: "bg-emerald-500", w: "w-full" },
  ][s.length < 8 ? 0 : pontos];
}

export default function FormularioSenha() {
  const [estado, acao] = useActionState<EstadoSenha, FormData>(trocarSenha, {});
  const [nova, setNova] = useState("");
  const [ver, setVer] = useState(false);
  const f = forca(nova);

  return (
    <form action={acao} className="space-y-4">
      <div>
        <label htmlFor="atual" className="mb-1.5 block text-[13px] font-medium text-carvao-700">
          Senha atual
        </label>
        <input id="atual" name="atual" type={ver ? "text" : "password"} autoComplete="current-password" required maxLength={64} className="campo" />
      </div>
      <div>
        <label htmlFor="nova" className="mb-1.5 block text-[13px] font-medium text-carvao-700">
          Senha nova
        </label>
        <input
          id="nova"
          name="nova"
          type={ver ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={64}
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          className="campo"
        />
        {f ? (
          <div className="mt-2 flex items-center gap-2.5">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-preenche">
              <span className={`block h-full rounded-full transition-all duration-300 ${f.cor} ${f.w}`} />
            </span>
            <span className="w-20 text-right text-[12px] font-semibold text-carvao-500">{f.t}</span>
          </div>
        ) : null}
      </div>
      <div>
        <label htmlFor="confirma" className="mb-1.5 block text-[13px] font-medium text-carvao-700">
          Repita a senha nova
        </label>
        <input id="confirma" name="confirma" type={ver ? "text" : "password"} autoComplete="new-password" required maxLength={64} className="campo" />
      </div>
      <label className="flex items-center gap-2 text-[13px] text-carvao-500">
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} className="h-4 w-4 accent-vitta-500" />
        Mostrar as senhas
      </label>

      {estado.erro ? (
        <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm font-medium text-rose-600">
          {estado.erro}
        </p>
      ) : null}

      <Botao />
    </form>
  );
}
