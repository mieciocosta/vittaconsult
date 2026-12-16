"use client";

import { useMemo, useState } from "react";
import type { Conversa, Familia, Mensagem } from "./tipos";
import { montarCartao, lerCartao, numBR, LOCAL_CLINICA, type DadosCartao, type TipoCartao } from "@/lib/cartao";
import { hojeISO } from "@/lib/datas";

/**
 * 📅 A folha do Cartão de agendamento: chega PREENCHIDA (o próximo atendimento
 * que o VittaMed mandou; senão o último cartão que já circulou na conversa;
 * senão o nome do cliente e o dia de hoje), a atendente confere, vê a prévia
 * e manda pra caixa de escrever. NADA sai sozinho: ela toca em enviar.
 * O texto nasce em lib/cartao.ts (fonte única); aqui só se escolhe o que entra.
 */
const TIPOS: { v: TipoCartao; r: string }[] = [
  { v: "confirmado", r: "✅ Confirmado" },
  { v: "pre_agendado", r: "📌 Pré-agendado" },
  { v: "lembrete_amanha", r: "🔔 É amanhã" },
  { v: "lembrete_hoje", r: "🔔 É hoje" },
];
const FORMAS = ["À vista", "Pix", "Crédito", "Boleto"];

type Campos = {
  cliente: string;
  paciente: string;
  data: string;
  hora: string;
  profissional: string;
  especialidade: string;
  emCasa: boolean;
  endereco: string;
  servico: string;
  investimento: string;
  forma: string;
  parcelas: string;
  observacao: string;
};

function inicial(conversa: Conversa, familia: Familia | undefined, mensagens: Mensagem[]): { campos: Campos; origem: string } {
  const nome = conversa.nome.startsWith("Cliente VC-") ? "" : conversa.nome;
  const base: Campos = { cliente: nome, paciente: "", data: hojeISO(), hora: "", profissional: "", especialidade: "", emCasa: false, endereco: "", servico: "", investimento: "", forma: "", parcelas: "", observacao: "" };
  // 1) o próximo atendimento do VittaMed (o paciente com atendimento marcado mais perto)
  const comProximo = (familia?.pacientes ?? []).filter((p) => p.proximo).sort((a, b) => `${a.proximo!.dia} ${a.proximo!.hora}`.localeCompare(`${b.proximo!.dia} ${b.proximo!.hora}`));
  const p = comProximo[0];
  if (p?.proximo) {
    return {
      origem: `Preenchido com o próximo atendimento do VittaMed (${p.nome})`,
      campos: { ...base, cliente: p.responsavel || nome, paciente: p.nome, data: p.proximo.dia, hora: p.proximo.hora, profissional: p.proximo.profissional ?? "", especialidade: p.proximo.especialidade ?? "", servico: p.proximo.nomeTipo + (p.proximo.especialidade ? ` de ${p.proximo.especialidade}` : "") },
    };
  }
  // 2) o último cartão que já circulou nesta conversa
  for (let i = mensagens.length - 1; i >= 0; i--) {
    const m = mensagens[i];
    if (m.direcao !== "SAIDA" || m.tipo !== "TEXTO") continue;
    const c = lerCartao(m.texto);
    if (!c) continue;
    const emCasa = !!c.local && !/cl[íi]nica|vittalis|renascen/i.test(c.local);
    return {
      origem: "Preenchido com o último cartão enviado nesta conversa",
      campos: {
        ...base,
        cliente: c.cliente ?? nome,
        paciente: c.paciente ?? "",
        data: c.data ?? base.data,
        hora: c.hora ?? "",
        profissional: c.profissional ?? "",
        especialidade: c.especialidade ?? "",
        emCasa,
        endereco: emCasa ? String(c.local).replace(/^na resid[êe]ncia:?\s*/i, "") : "",
        servico: c.servico ?? "",
        investimento: c.investimento != null ? String(c.investimento).replace(".", ",") : "",
        forma: c.formaPagamento ?? "",
        parcelas: c.parcelas ? String(c.parcelas) : "",
        observacao: c.observacao ?? "",
      },
    };
  }
  // 3) o paciente da família mesmo sem atendimento marcado
  const q = familia?.pacientes[0];
  if (q) return { origem: `Paciente do VittaMed (${q.nome}), ainda sem atendimento marcado lá`, campos: { ...base, cliente: q.responsavel || nome, paciente: q.nome, profissional: q.profissional ?? "" } };
  return { origem: "Preencha os dados do agendamento", campos: base };
}

export default function FolhaCartao({ conversa, familia, mensagens, onFechar, onUsar }: { conversa: Conversa; familia?: Familia; mensagens: Mensagem[]; onFechar: () => void; onUsar: (texto: string) => void }) {
  const [{ campos: c0, origem }] = useState(() => inicial(conversa, familia, mensagens));
  const [c, setC] = useState<Campos>(c0);
  const [tipo, setTipo] = useState<TipoCartao>("confirmado");
  const m = (k: keyof Campos) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC((v) => ({ ...v, [k]: e.target.value }));

  const dados: DadosCartao = useMemo(
    () => ({
      cliente: c.cliente,
      paciente: c.paciente,
      data: c.data,
      hora: c.hora,
      profissional: c.profissional,
      especialidade: c.especialidade,
      local: c.emCasa ? `Na residência${c.endereco.trim() ? `: ${c.endereco.trim()}` : ""}` : LOCAL_CLINICA,
      servico: c.servico,
      investimento: c.investimento.trim() ? (numBR(c.investimento) ?? c.investimento) : null,
      formaPagamento: c.forma,
      parcelas: c.parcelas,
      observacao: c.observacao,
      setor: conversa.setor,
    }),
    [c, conversa.setor],
  );
  const texto = useMemo(() => montarCartao(dados, tipo), [dados, tipo]);
  const falta = [!c.cliente.trim() && "o nome do cliente", !/^\d{4}-\d{2}-\d{2}$/.test(c.data) && "a data", !/^\d{1,2}:\d{2}$/.test(c.hora) && "o horário", !c.servico.trim() && "o serviço"].filter(Boolean) as string[];
  const invRuim = c.investimento.trim() !== "" && numBR(c.investimento) == null;
  const inv = numBR(c.investimento);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label="Cartão de agendamento">
      <button type="button" aria-label="Fechar" onClick={onFechar} className="absolute inset-0 bg-black/30" />
      <div className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-fundo shadow-elevado lg:max-w-3xl lg:rounded-[28px]">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="text-[20px] font-bold tracking-[-0.02em] text-carvao-900">📅 Cartão de agendamento</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full bg-preenche text-carvao-600">✕</button>
        </div>
        <p className="px-5 pt-1 text-[12px] text-carvao-500">{origem}. O cartão vai pra caixa de escrever: você confere e toca em enviar.</p>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-2">
          <div className="grid content-start gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {TIPOS.map((t) => (
                <button key={t.v} type="button" onClick={() => setTipo(t.v)} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition active:scale-95 ${tipo === t.v ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>
                  {t.r}
                </button>
              ))}
            </div>
            <label className="text-[13px] font-semibold text-carvao-700">
              Cliente (quem recebe)
              <input value={c.cliente} onChange={m("cliente")} className="campo mt-1" placeholder="Nome da mãe ou do responsável" />
            </label>
            <label className="text-[13px] font-semibold text-carvao-700">
              Paciente
              <input value={c.paciente} onChange={m("paciente")} className="campo mt-1" placeholder="Nome da criança (ou o próprio cliente)" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[13px] font-semibold text-carvao-700">
                Data
                <input type="date" value={c.data} onChange={m("data")} className="campo mt-1" />
              </label>
              <label className="text-[13px] font-semibold text-carvao-700">
                Horário
                <input type="time" value={c.hora} onChange={m("hora")} className="campo mt-1" />
              </label>
            </div>
            <label className="text-[13px] font-semibold text-carvao-700">
              Serviço
              <input value={c.servico} onChange={m("servico")} className="campo mt-1" placeholder="Consulta de Neuropediatria, Sessão de fono…" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[13px] font-semibold text-carvao-700">
                Profissional
                <input value={c.profissional} onChange={m("profissional")} className="campo mt-1" placeholder="Dra. Nome" />
              </label>
              <label className="text-[13px] font-semibold text-carvao-700">
                Especialidade
                <input value={c.especialidade} onChange={m("especialidade")} className="campo mt-1" placeholder="Neuropediatra" />
              </label>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-carvao-700">Onde vai ser</p>
              <div className="mt-1 flex gap-1.5">
                <button type="button" onClick={() => setC((v) => ({ ...v, emCasa: false }))} className={`flex-1 rounded-xl px-3 py-2 text-[13px] font-semibold ${!c.emCasa ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>🏥 Na clínica</button>
                <button type="button" onClick={() => setC((v) => ({ ...v, emCasa: true }))} className={`flex-1 rounded-xl px-3 py-2 text-[13px] font-semibold ${c.emCasa ? "bg-botao text-white" : "bg-preenche text-carvao-700"}`}>🏠 Na residência</button>
              </div>
              {c.emCasa ? <input value={c.endereco} onChange={m("endereco")} className="campo mt-2" placeholder="Endereço da família (opcional)" /> : null}
            </div>
            <div className="grid grid-cols-[1fr_auto_auto] gap-2">
              <label className="text-[13px] font-semibold text-carvao-700">
                Investimento (opcional)
                <input value={c.investimento} onChange={m("investimento")} inputMode="decimal" className="campo mt-1" placeholder="1.500,00" />
                <span className={`mt-0.5 block text-[11px] font-normal ${invRuim ? "text-rose-600" : "text-carvao-500"}`}>{invRuim ? "Valor não entendido" : inv != null ? `Vai sair: R$ ${inv.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "Sem valor, a linha não aparece"}</span>
              </label>
              <label className="text-[13px] font-semibold text-carvao-700">
                Forma
                <select value={c.forma} onChange={(e) => setC((v) => ({ ...v, forma: e.target.value }))} className="campo mt-1">
                  <option value="">—</option>
                  {FORMAS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label className="text-[13px] font-semibold text-carvao-700">
                Parcelas
                <input value={c.parcelas} onChange={m("parcelas")} inputMode="numeric" className="campo mt-1 w-20" placeholder="1" disabled={!/Crédito|Boleto/.test(c.forma)} />
              </label>
            </div>
            <label className="text-[13px] font-semibold text-carvao-700">
              Observação (vai no cartão do cliente)
              <textarea value={c.observacao} onChange={m("observacao")} rows={2} className="campo mt-1" placeholder="Opcional: trazer exames anteriores, chegar 10 min antes…" />
            </label>
          </div>
          <div className="flex min-h-0 flex-col">
            <p className="mb-1 text-[13px] font-semibold text-carvao-700">Prévia, como o cliente vai ver</p>
            <pre className="vc-fundo-chat min-h-[200px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-2xl p-4 font-sans text-[14px] leading-[1.45] text-carvao-900 ring-1 ring-inset ring-separador" data-testid="previa-cartao">{texto}</pre>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separador px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
          <p className="text-[12px] text-amber-700">{falta.length ? `Falta preencher: ${falta.join(", ")}` : invRuim ? "Confira o valor do investimento" : "Tudo preenchido"}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => navigator.clipboard?.writeText(texto).catch(() => {})} className="botao-secundario">📋 Copiar</button>
            <button type="button" disabled={falta.length > 0 || invRuim} onClick={() => onUsar(texto)} className="botao-primario disabled:opacity-50">✍️ Pôr na caixa de escrever</button>
          </div>
        </div>
      </div>
    </div>
  );
}
