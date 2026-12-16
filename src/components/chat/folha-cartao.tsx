"use client";

import { useEffect, useMemo, useState } from "react";
import type { Conversa, Familia, Mensagem } from "./tipos";
import { pedir } from "./tipos";
import { montarCartao, lerCartao, numBR, LOCAL_CLINICA, diaDaSemana, type DadosCartao, type TipoCartao } from "@/lib/cartao";
import { hojeISO } from "@/lib/datas";
import { LIMITE } from "@/lib/limites";
import { mascaraDinheiro } from "@/lib/mascaras";
import { Campo, Escolhas, Segmento, Contador, Etapa } from "@/components/formulario";

/**
 * 📅 A folha do Cartão de agendamento (UX refeita em 16/12, pedido do dono:
 * "intuitivo, evitar digitar muito"). Chega PREENCHIDA (o próximo atendimento
 * que o VittaMed mandou; senão o último cartão que já circulou; senão o nome
 * do cliente e hoje) e o resto é TOQUE: paciente, data, horário, serviço,
 * profissional, local e pagamento são chips; digitar é só pra exceção.
 * NADA sai sozinho: o cartão vai pra caixa de escrever e a atendente envia.
 * O texto nasce em lib/cartao.ts (fonte única); aqui só se escolhe o que entra.
 */
const TIPOS: { v: TipoCartao; r: string }[] = [
  { v: "confirmado", r: "✅ Confirmado" },
  { v: "pre_agendado", r: "📌 Pré-agendado" },
  { v: "lembrete_amanha", r: "🔔 É amanhã" },
  { v: "lembrete_hoje", r: "🔔 É hoje" },
];
const FORMAS = ["Pix", "À vista", "Crédito", "Boleto"];
const HORAS = Array.from({ length: 13 }, (_, i) => String(7 + i).padStart(2, "0"));
const MINUTOS = ["00", "15", "30", "45"];
const OBSERVACOES = ["Chegar 10 minutos antes", "Trazer exames anteriores", "Trazer documento da criança", "Trazer o relatório da escola"];
const OUTRO = "__outro__";

type Opcoes = { servicos: string[]; profissionais: { id: string; nome: string; especialidade: string }[]; horarios: string[] };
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
  parcelas: number;
  observacao: string;
};

/** "Consulta" + "Neuropediatria" = "Consulta de Neuropediatria"; "Avaliação neuropsicológica" já diz tudo (mesma régua da API de opções). */
const nomeServico = (tipo: string, esp: string | null | undefined) => {
  const e = (esp ?? "").trim();
  if (!e || /\b(sess|terapia)/i.test(tipo) || tipo.toLowerCase().includes(e.toLowerCase()) || e.toLowerCase().includes(tipo.toLowerCase())) return tipo.trim();
  return `${tipo} de ${e}`.trim();
};
const somaDias = (iso: string, n: number) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const semCurto = (iso: string) => diaDaSemana(iso).slice(0, 3).toLowerCase();

function inicial(conversa: Conversa, familia: Familia | undefined, mensagens: Mensagem[]): { campos: Campos; origem: string } {
  const nome = conversa.nome.startsWith("Cliente VC-") ? "" : conversa.nome;
  const base: Campos = { cliente: nome, paciente: "", data: hojeISO(), hora: "", profissional: "", especialidade: "", emCasa: false, endereco: "", servico: "", investimento: "", forma: "", parcelas: 1, observacao: "" };
  // 1) o próximo atendimento do VittaMed (o paciente com atendimento marcado mais perto)
  const comProximo = (familia?.pacientes ?? []).filter((p) => p.proximo).sort((a, b) => `${a.proximo!.dia} ${a.proximo!.hora}`.localeCompare(`${b.proximo!.dia} ${b.proximo!.hora}`));
  const p = comProximo[0];
  if (p?.proximo) {
    return {
      origem: `Preenchido com o próximo atendimento do VittaMed (${p.nome})`,
      campos: { ...base, cliente: p.responsavel || nome, paciente: p.nome, data: p.proximo.dia, hora: p.proximo.hora, profissional: p.proximo.profissional ?? "", especialidade: p.proximo.especialidade ?? "", servico: nomeServico(p.proximo.nomeTipo, p.proximo.especialidade) },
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
        investimento: c.investimento != null ? mascaraDinheiro(Number(c.investimento).toFixed(2)) : "",
        forma: c.formaPagamento ?? "",
        parcelas: Number(c.parcelas) || 1,
        observacao: c.observacao ?? "",
      },
    };
  }
  // 3) o paciente da família mesmo sem atendimento marcado
  const q = familia?.pacientes[0];
  if (q) return { origem: `Paciente do VittaMed (${q.nome}), ainda sem atendimento marcado lá`, campos: { ...base, cliente: q.responsavel || nome, paciente: q.nome, profissional: q.profissional ?? "" } };
  return { origem: "Toque nas opções: quase nada precisa ser digitado", campos: base };
}

export default function FolhaCartao({ conversa, familia, mensagens, onFechar, onUsar }: { conversa: Conversa; familia?: Familia; mensagens: Mensagem[]; onFechar: () => void; onUsar: (texto: string) => void }) {
  const [{ campos: c0, origem }] = useState(() => inicial(conversa, familia, mensagens));
  const [c, setC] = useState<Campos>(c0);
  const [tipo, setTipo] = useState<TipoCartao>("confirmado");
  const [opcoes, setOpcoes] = useState<Opcoes>({ servicos: [], profissionais: [], horarios: [] });
  // "Outro": o chip que abre a caixa de digitar, só quando a escolha não serve
  const [outroPaciente, setOutroPaciente] = useState(false);
  const [outraData, setOutraData] = useState(false);
  const [outroServico, setOutroServico] = useState(false);
  const [outroProf, setOutroProf] = useState(false);
  const [comPagamento, setComPagamento] = useState(!!c0.investimento);
  const hoje = hojeISO();
  useEffect(() => {
    pedir<Opcoes>("/api/agenda-opcoes").then(setOpcoes).catch(() => {});
    const ao = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", ao);
    return () => window.removeEventListener("keydown", ao);
  }, [onFechar]);
  const m = (k: keyof Campos) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC((v) => ({ ...v, [k]: e.target.value }));
  const pat = (k: Partial<Campos>) => setC((v) => ({ ...v, ...k }));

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
      investimento: comPagamento && c.investimento.trim() ? (numBR(c.investimento) ?? c.investimento) : null,
      formaPagamento: comPagamento ? c.forma : "",
      parcelas: comPagamento ? c.parcelas : "",
      observacao: c.observacao,
      setor: conversa.setor,
    }),
    [c, comPagamento, conversa.setor],
  );
  const texto = useMemo(() => montarCartao(dados, tipo), [dados, tipo]);
  const falta = [!c.cliente.trim() && "o nome do cliente", !/^\d{4}-\d{2}-\d{2}$/.test(c.data) && "a data", !/^\d{1,2}:\d{2}$/.test(c.hora) && "o horário", !c.servico.trim() && "o serviço"].filter(Boolean) as string[];
  const invRuim = comPagamento && c.investimento.trim() !== "" && numBR(c.investimento) == null;
  const inv = numBR(c.investimento);

  // escolhas
  const pacientes = familia?.pacientes ?? [];
  const dias = [hoje, ...Array.from({ length: 6 }, (_, i) => somaDias(hoje, i + 1))];
  const dataNaLista = dias.includes(c.data);
  const [hh, mm] = /^\d{1,2}:\d{2}$/.test(c.hora) ? c.hora.padStart(5, "0").split(":") : ["", ""];
  const servicos = useMemo(() => {
    const xs = [...opcoes.servicos];
    if (c.servico && !xs.some((s) => s.toLowerCase() === c.servico.toLowerCase())) xs.unshift(c.servico);
    return xs;
  }, [opcoes.servicos, c.servico]);
  const servicoNaLista = servicos.some((s) => s.toLowerCase() === c.servico.trim().toLowerCase());
  const profs = opcoes.profissionais;
  const profNaLista = profs.some((p) => p.nome === c.profissional);
  const parcelavel = /Crédito|Boleto/.test(c.forma);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label="Cartão de agendamento">
      <button type="button" aria-label="Fechar" onClick={onFechar} className="absolute inset-0 bg-black/30" />
      <div className="relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-fundo shadow-elevado lg:max-w-4xl lg:rounded-[28px]">
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-carvao-900">📅 Cartão de agendamento</h2>
            <p className="truncate text-[12px] text-carvao-500">{origem}. Vai pra caixa de escrever: você confere e toca em enviar.</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-preenche text-carvao-600">✕</button>
        </div>
        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[1fr_minmax(300px,0.8fr)]">
          <div className="grid content-start gap-4">
            <Escolhas opcoes={TIPOS} valor={tipo} onChange={(v) => v && setTipo(v)} testid="cartao-tipo" />

            <Etapa n={1} titulo="Quem" />
            <div className="vc-grade">
              <Campo rotulo="Cliente (quem recebe)" htmlFor="ct-cliente">
                <input id="ct-cliente" value={c.cliente} onChange={m("cliente")} maxLength={LIMITE.nome} className="campo" placeholder="Nome da mãe ou do responsável" />
              </Campo>
              <Campo rotulo="Paciente" opcional dica={pacientes.length ? "Do VittaMed, pelo telefone desta conversa" : "Deixe em branco se for o próprio cliente"}>
                {pacientes.length && !outroPaciente ? (
                  <Escolhas
                    opcoes={[...pacientes.map((p) => ({ v: p.nome, r: `👶🏻 ${p.nome}${p.idade ? ` · ${p.idade}` : ""}` })), { v: OUTRO, r: "＋ Outro nome" }]}
                    valor={c.paciente}
                    limpar
                    onChange={(v) => (v === OUTRO ? (setOutroPaciente(true), pat({ paciente: "" })) : pat({ paciente: v }))}
                  />
                ) : (
                  <input value={c.paciente} onChange={m("paciente")} maxLength={LIMITE.nome} className="campo" placeholder="Nome da criança (ou o próprio cliente)" autoFocus={outroPaciente} />
                )}
              </Campo>
            </div>

            <Etapa n={2} titulo="Quando" />
            <Campo rotulo="Data">
              <div className="flex flex-wrap items-center gap-1.5">
                <Escolhas
                  opcoes={[...dias.map((d, i) => ({ v: d, r: i === 0 ? "Hoje" : i === 1 ? "Amanhã" : `${semCurto(d)} ${ddmm(d)}` })), { v: OUTRO, r: dataNaLista || outraData ? "📅 Outra" : `📅 ${ddmm(c.data)} ${semCurto(c.data)}` }]}
                  valor={dataNaLista && !outraData ? c.data : OUTRO}
                  onChange={(v) => (v === OUTRO ? setOutraData(true) : (setOutraData(false), pat({ data: v })))}
                  testid="cartao-data"
                />
                {outraData || !dataNaLista ? <input type="date" value={c.data} onChange={(e) => pat({ data: e.target.value })} className="campo w-auto" aria-label="Outra data" /> : null}
              </div>
            </Campo>
            <Campo rotulo="Horário" dica={c.hora ? `Às ${c.hora}` : "Toque na hora e nos minutos"}>
              <div className="grid gap-2">
                {opcoes.horarios.length ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-carvao-400">Mais usados</span>
                    <Escolhas tamanho="sm" opcoes={opcoes.horarios.map((h) => ({ v: h, r: h }))} valor={c.hora.padStart(5, "0")} onChange={(v) => pat({ hora: v })} />
                  </div>
                ) : null}
                <Escolhas tamanho="sm" opcoes={HORAS.map((h) => ({ v: h, r: `${h}h` }))} valor={hh} onChange={(v) => v && pat({ hora: `${v}:${mm || "00"}` })} testid="cartao-hora" />
                <Escolhas tamanho="sm" opcoes={MINUTOS.map((x) => ({ v: x, r: `:${x}` }))} valor={mm} onChange={(v) => v && pat({ hora: `${hh || "08"}:${v}` })} testid="cartao-minuto" />
              </div>
            </Campo>

            <Etapa n={3} titulo="O quê" />
            <Campo rotulo="Serviço" dica={opcoes.servicos.length ? "Os que a clínica mais marca no VittaMed" : undefined}>
              {!outroServico ? (
                <Escolhas opcoes={[...servicos.map((s) => ({ v: s, r: s })), { v: OUTRO, r: "＋ Outro" }]} valor={servicoNaLista ? servicos.find((s) => s.toLowerCase() === c.servico.trim().toLowerCase()) ?? "" : ""} onChange={(v) => (v === OUTRO ? (setOutroServico(true), pat({ servico: "" })) : pat({ servico: v }))} testid="cartao-servico" />
              ) : (
                <input value={c.servico} onChange={m("servico")} maxLength={LIMITE.servico} className="campo" placeholder="Consulta de Neuropediatria, Sessão de fono…" autoFocus />
              )}
            </Campo>
            <Campo rotulo="Profissional" opcional dica={profs.length ? "A especialidade entra sozinha" : undefined}>
              {profs.length && !outroProf ? (
                <Escolhas
                  opcoes={[...profs.map((p) => ({ v: p.nome, r: p.especialidade ? `${p.nome} · ${p.especialidade}` : p.nome })), { v: OUTRO, r: "＋ Outro" }]}
                  valor={profNaLista ? c.profissional : c.profissional ? OUTRO : ""}
                  limpar
                  onChange={(v) => (v === OUTRO ? (setOutroProf(true), pat({ profissional: "", especialidade: "" })) : v ? pat({ profissional: v, especialidade: profs.find((p) => p.nome === v)?.especialidade ?? "" }) : pat({ profissional: "", especialidade: "" }))}
                  testid="cartao-prof"
                />
              ) : (
                <div className="vc-grade">
                  <input value={c.profissional} onChange={m("profissional")} maxLength={LIMITE.profissional} className="campo" placeholder="Dra. Nome" autoFocus={outroProf} />
                  <input value={c.especialidade} onChange={m("especialidade")} maxLength={LIMITE.especialidade} className="campo" placeholder="Especialidade" />
                </div>
              )}
            </Campo>
            <Campo rotulo="Onde vai ser">
              <Segmento opcoes={[{ v: "clinica", r: "🏥 Na clínica" }, { v: "casa", r: "🏠 Na residência" }]} valor={c.emCasa ? "casa" : "clinica"} onChange={(v) => pat({ emCasa: v === "casa" })} />
              {c.emCasa ? <input value={c.endereco} onChange={m("endereco")} maxLength={LIMITE.endereco} className="campo mt-2" placeholder="Endereço da família (opcional)" /> : null}
            </Campo>

            <Etapa n={4} titulo="Pagamento e observação" dica="opcional" />
            {!comPagamento ? (
              <button type="button" onClick={() => setComPagamento(true)} className="vc-chip self-start px-3 py-1.5 text-[13px]" data-testid="cartao-com-pagamento">＋ Investimento</button>
            ) : (
              <div className="vc-grade">
                <Campo rotulo="Investimento" erro={invRuim ? "Valor não entendido" : null} dica={inv != null ? `R$ ${inv.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} · digite só os números` : "Digite só os números: 35000 vira 350,00"}>
                  <input value={c.investimento} onChange={(e) => pat({ investimento: mascaraDinheiro(e.target.value) })} maxLength={LIMITE.valor} inputMode="numeric" className="campo" placeholder="0,00" autoFocus={!c.investimento} />
                </Campo>
                <Campo rotulo="Forma de pagamento">
                  <Escolhas opcoes={FORMAS.map((f) => ({ v: f, r: f }))} valor={c.forma} limpar onChange={(v) => pat({ forma: v, parcelas: /Crédito|Boleto/.test(v) ? c.parcelas : 1 })} testid="cartao-forma" />
                </Campo>
                {parcelavel ? (
                  <Campo rotulo="Parcelas">
                    <Contador valor={c.parcelas} min={1} max={12} onChange={(n) => pat({ parcelas: n })} sufixo={(n) => `${n}x`} testid="cartao-parcelas" />
                  </Campo>
                ) : null}
              </div>
            )}
            <Campo rotulo="Observação" opcional dica="Vai no cartão do cliente">
              <Escolhas tamanho="sm" opcoes={OBSERVACOES.map((o) => ({ v: o, r: o }))} valor={OBSERVACOES.includes(c.observacao) ? c.observacao : ""} limpar onChange={(v) => pat({ observacao: v })} />
              <textarea value={c.observacao} onChange={m("observacao")} maxLength={LIMITE.observacao} rows={2} className="campo mt-2" placeholder="Ou escreva a sua" />
            </Campo>
          </div>
          <div className="flex min-h-0 flex-col lg:sticky lg:top-0 lg:max-h-[calc(94dvh-150px)] lg:self-start">
            <p className="mb-1 text-[13px] font-semibold text-carvao-700">Prévia, como o cliente vai ver</p>
            <pre className="vc-fundo-chat min-h-[200px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-2xl p-4 font-sans text-[14px] leading-[1.45] text-carvao-900 ring-1 ring-inset ring-separador" data-testid="previa-cartao">{texto}</pre>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separador px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
          <p className={`min-w-0 text-[12px] ${falta.length || invRuim ? "text-amber-700" : "text-emerald-700"}`}>{falta.length ? `Falta preencher: ${falta.join(", ")}` : invRuim ? "Confira o valor do investimento" : "✅ Tudo preenchido"}</p>
          <div className="vc-acoes">
            <button type="button" onClick={() => navigator.clipboard?.writeText(texto).catch(() => {})} className="botao-secundario">Copiar</button>
            <button type="button" disabled={falta.length > 0 || invRuim} onClick={() => onUsar(texto)} className="botao-primario disabled:opacity-50" title="O cartão vai pra caixa de escrever; você confere e envia">Usar o cartão</button>
          </div>
        </div>
      </div>
    </div>
  );
}
