"use client";

import { useEffect, useState } from "react";
import { avisar } from "@/components/ilha";
import { pedir } from "@/components/chat/tipos";

type Resposta = { id: string; atalho: string; titulo: string; texto: string; setor: "CONSULTAS" | "TERAPIAS" | null };

export default function Respostas() {
  const [lista, setLista] = useState<Resposta[]>([]);
  const [podeEditar, setPodeEditar] = useState(false);
  const [editando, setEditando] = useState<Partial<Resposta> | null>(null);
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
              {podeEditar ? <button type="button" onClick={() => setEditando(r)} className="botao-fantasma text-[13px]">Editar</button> : null}
              {podeEditar ? <button type="button" onClick={() => apagar(r)} className="botao-fantasma text-[13px] text-rose-600">Apagar</button> : null}
            </div>
          </div>
        ))}
      </div>
      {podeEditar && !editando ? <button type="button" onClick={() => setEditando({ atalho: "", titulo: "", texto: "", setor: null })} className="botao-primario">＋ Nova resposta pronta</button> : null}
      {editando ? (
        <div className="cartao space-y-3 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={editando.atalho ?? ""} onChange={(e) => setEditando({ ...editando, atalho: e.target.value })} className="campo" placeholder="atalho (ex.: endereco)" />
            <input value={editando.titulo ?? ""} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} className="campo" placeholder="Título" />
          </div>
          <textarea value={editando.texto ?? ""} onChange={(e) => setEditando({ ...editando, texto: e.target.value })} rows={5} className="campo" placeholder="O texto que vai pra caixa de escrever" />
          <div className="flex gap-2">
            <button type="button" onClick={salvar} className="botao-primario">Salvar</button>
            <button type="button" onClick={() => setEditando(null)} className="botao-secundario">Cancelar</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
