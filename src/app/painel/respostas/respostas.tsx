"use client";

import { useEffect, useState } from "react";
import { avisar } from "@/components/ilha";
import { pedir } from "@/components/chat/tipos";
import { Campo, Escolhas } from "@/components/formulario";
import { LIMITE } from "@/lib/limites";

/** "Endereço da clínica" → "endereco": o atalho nasce do título (UX, 16/12: menos digitação). */
const atalhoDe = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, LIMITE.atalho);

type Resposta = { id: string; atalho: string; titulo: string; texto: string; setor: "CONSULTAS" | "TERAPIAS" | null };

export default function Respostas() {
  const [lista, setLista] = useState<Resposta[]>([]);
  const [podeEditar, setPodeEditar] = useState(false);
  const [editando, setEditando] = useState<Partial<Resposta> | null>(null);
  const [atalhoMexido, setAtalhoMexido] = useState(false); // a pessoa escreveu o atalho à mão: o título para de mandar
  const carregar = () => pedir<{ respostas: Resposta[]; podeEditar: boolean }>("/api/respostas").then((r) => { setLista(r.respostas); setPodeEditar(r.podeEditar); }).catch((e) => avisar(e.message, { erro: true }));
  useEffect(() => { carregar(); }, []);

  async function salvar() {
    if (!editando) return;
    try {
      await pedir("/api/respostas", { method: "POST", body: JSON.stringify(editando) });
      avisar("Resposta salva");
      setEditando(null);
      carregar();
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  }
  async function apagar(r: Resposta) {
    try {
      await pedir("/api/respostas", { method: "POST", body: JSON.stringify({ id: r.id, apagar: true }) });
      carregar();
      avisar(`Apagada: /${r.atalho}`, { desfazer: async () => { await pedir("/api/respostas", { method: "POST", body: JSON.stringify({ atalho: r.atalho, titulo: r.titulo, texto: r.texto, setor: r.setor }) }); carregar(); } });
    } catch (e) {
      avisar((e as Error).message, { erro: true });
    }
  }

  return (
    <div className="space-y-4">
      {!lista.length ? <p className="cartao p-5 text-sm text-carvao-500">Nenhuma resposta pronta ainda.{podeEditar ? " Crie a primeira abaixo." : " A gestão cadastra aqui."}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {lista.map((r) => (
          <div key={r.id} className="cartao p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-carvao-900">{r.titulo}</p>
              <code className="rounded-full bg-preenche px-2 py-0.5 text-[12px] font-semibold text-vitta-700">/{r.atalho}</code>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[14px] text-carvao-600">{r.texto}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => { navigator.clipboard?.writeText(r.texto); avisar("Copiado"); }} className="botao-fantasma text-[13px]">Copiar</button>
              {podeEditar ? <button type="button" onClick={() => { setAtalhoMexido(true); setEditando(r); }} className="botao-fantasma text-[13px]">Editar</button> : null}
              {podeEditar ? <button type="button" onClick={() => apagar(r)} className="botao-fantasma text-[13px] text-rose-600">Apagar</button> : null}
            </div>
          </div>
        ))}
      </div>
      {podeEditar && !editando ? <button type="button" onClick={() => { setAtalhoMexido(false); setEditando({ atalho: "", titulo: "", texto: "", setor: null }); }} className="botao-primario">＋ Nova resposta</button> : null}
      {editando ? (
        <div className="cartao space-y-4 p-5" data-testid="form-resposta">
          <div>
            <h2 className="text-[17px] font-semibold text-carvao-900">{editando.id ? "Editar resposta" : "Nova resposta pronta"}</h2>
            <p className="text-[13px] text-carvao-500">O atalho nasce do título: na conversa, a equipe digita / e ele aparece.</p>
          </div>
          <div className="vc-grade">
            <Campo rotulo="Título" htmlFor="rp-titulo">
              <input id="rp-titulo" maxLength={LIMITE.tituloResposta} value={editando.titulo ?? ""} onChange={(e) => setEditando({ ...editando, titulo: e.target.value, atalho: atalhoMexido ? editando.atalho : atalhoDe(e.target.value) })} className="campo" placeholder="Endereço da clínica" autoFocus />
            </Campo>
            <Campo rotulo="Atalho" htmlFor="rp-atalho" dica={editando.atalho ? `Na conversa: /${editando.atalho}` : "Só letras e números, sem espaço"}>
              <div className="flex items-center gap-1">
                <span className="text-[15px] font-semibold text-carvao-400">/</span>
                <input id="rp-atalho" maxLength={LIMITE.atalho} value={editando.atalho ?? ""} onChange={(e) => { setAtalhoMexido(true); setEditando({ ...editando, atalho: atalhoDe(e.target.value) }); }} className="campo" placeholder="endereco" />
              </div>
            </Campo>
          </div>
          <Campo rotulo="Setor" dica="Em branco, vale pros dois">
            <Escolhas opcoes={[{ v: "CONSULTAS", r: "🩺 Consultas" }, { v: "TERAPIAS", r: "🧩 Terapias" }]} valor={editando.setor ?? ""} limpar onChange={(v) => setEditando({ ...editando, setor: (v || null) as Resposta["setor"] })} />
          </Campo>
          <Campo rotulo="Texto" htmlFor="rp-texto" dica="Vai pra caixa de escrever da atendente: ela confere e envia">
            <textarea id="rp-texto" maxLength={LIMITE.textoResposta} value={editando.texto ?? ""} onChange={(e) => setEditando({ ...editando, texto: e.target.value })} rows={5} className="campo" placeholder="Olá! Nosso endereço é…" />
          </Campo>
          <div className="vc-acoes">
            <button type="button" onClick={salvar} disabled={!editando.titulo?.trim() || !editando.atalho?.trim() || !editando.texto?.trim()} className="botao-primario">Salvar</button>
            <button type="button" onClick={() => setEditando(null)} className="botao-secundario">Cancelar</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
