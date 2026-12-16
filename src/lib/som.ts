/**
 * 🔔 O som de mensagem nova, no espírito do iOS (pedido do dono, 16/12: "um som
 * chique, voltado do iOS"; depois, "não gostei do som": virou escolha).
 * Três toques, todos gerados no próprio navegador com WebAudio (nenhum arquivo,
 * nenhum serviço de fora), e a pessoa escolhe o dela no 🔔 do topo da lista:
 *   suave   (padrão) três notas de marimba em arpejo curto, C6 E6 G6, bem macias
 *   cristal os dois sininhos de vidro de antes (E6 → B6)
 *   gota    uma gota d'água: nota que desliza pra cima e some
 * Toca só depois de a pessoa ter interagido com a página (regra dos
 * navegadores) e respeita a escolha dela (vc_som = "0" desliga; vc_som_tom = o toque).
 */
let ctx: AudioContext | null = null;
let ultimo = 0;

export type Tom = "suave" | "cristal" | "gota";
export const TONS: { k: Tom; nome: string; dica: string }[] = [
  { k: "suave", nome: "Suave", dica: "três notas de marimba, bem macias" },
  { k: "cristal", nome: "Cristal", dica: "dois sininhos de vidro" },
  { k: "gota", nome: "Gota", dica: "uma gota d'água" },
];

export function somLigado() {
  return typeof window !== "undefined" && localStorage.getItem("vc_som") !== "0";
}
export function ligarSom(on: boolean) {
  localStorage.setItem("vc_som", on ? "1" : "0");
}
export function tomEscolhido(): Tom {
  if (typeof window === "undefined") return "suave";
  const v = localStorage.getItem("vc_som_tom");
  return v === "cristal" || v === "gota" ? v : "suave";
}
export function escolherTom(t: Tom) {
  localStorage.setItem("vc_som_tom", t);
}

function contexto() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function sino(c: AudioContext, freq: number, quando: number, ganho: number, dur: number) {
  const g = c.createGain();
  g.connect(c.destination);
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(ganho, quando + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, quando + dur);
  for (const [mult, peso] of [[1, 1], [2.76, 0.18], [5.4, 0.05]] as const) {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(freq * mult, quando);
    const gp = c.createGain();
    gp.gain.value = peso;
    o.connect(gp).connect(g);
    o.start(quando);
    o.stop(quando + dur + 0.05);
  }
}

/* marimba: fundamental + o 4º harmônico fraco (a barra de madeira), ataque de 4 ms, cauda curta e redonda */
function marimba(c: AudioContext, freq: number, quando: number, ganho: number, dur: number) {
  const g = c.createGain();
  g.connect(c.destination);
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(ganho, quando + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0006, quando + dur);
  for (const [mult, peso, tipo] of [[1, 1, "sine"], [4, 0.07, "sine"], [1, 0.12, "triangle"]] as const) {
    const o = c.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(freq * mult, quando);
    const gp = c.createGain();
    gp.gain.value = peso;
    o.connect(gp).connect(g);
    o.start(quando);
    o.stop(quando + dur + 0.05);
  }
}

function gota(c: AudioContext, quando: number, ganho: number) {
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(880, quando);
  o.frequency.exponentialRampToValueAtTime(1760, quando + 0.09);
  o.frequency.exponentialRampToValueAtTime(1320, quando + 0.4);
  const g = c.createGain();
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(ganho, quando + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0006, quando + 0.45);
  o.connect(g).connect(c.destination);
  o.start(quando);
  o.stop(quando + 0.5);
}

function tocarTom(c: AudioContext, tom: Tom) {
  const t = c.currentTime + 0.01;
  if (tom === "cristal") {
    sino(c, 1318.5, t, 0.16, 0.55); // E6
    sino(c, 1975.5, t + 0.13, 0.12, 0.7); // B6
  } else if (tom === "gota") {
    gota(c, t, 0.14);
  } else {
    marimba(c, 1046.5, t, 0.14, 0.42); // C6
    marimba(c, 1318.5, t + 0.085, 0.12, 0.42); // E6
    marimba(c, 1568.0, t + 0.17, 0.11, 0.55); // G6
  }
}

/** Mensagem nova de cliente. No máximo uma a cada 1,2 s, pra rajada não virar alarme. */
export function tocarChegada() {
  if (!somLigado()) return;
  const agora = Date.now();
  if (agora - ultimo < 1200) return;
  const c = contexto();
  if (!c || c.state !== "running") return;
  ultimo = agora;
  tocarTom(c, tomEscolhido());
}

/** Prévia de um toque (a pessoa escolhendo): sem a trava de 1,2 s. */
export function ouvirTom(tom: Tom) {
  const c = contexto();
  if (!c) return;
  const toca = () => { if (c.state === "running") tocarTom(c, tom); };
  if (c.state === "running") toca(); else c.resume().then(toca).catch(() => {});
}

/** Mensagem enviada: um toque curto e discreto, bem mais baixo. */
export function tocarEnvio() {
  if (!somLigado()) return;
  const c = contexto();
  if (!c || c.state !== "running") return;
  marimba(c, 987.8, c.currentTime + 0.01, 0.045, 0.2); // B5
}

/** Chamar uma vez num toque qualquer: libera o áudio no navegador. */
export function acordarSom() {
  contexto();
}
