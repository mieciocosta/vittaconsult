/**
 * 🔔 O som de mensagem nova, no espirito do iOS (pedido do dono, 16/12: "um som
 * chique, voltado do iOS"): dois sininhos de vidro em quinta (E6 → B6), com
 * ataque macio, cauda curta e um harmonico fraco, gerados no proprio
 * navegador com WebAudio. Nenhum arquivo baixado, nenhum servico de fora.
 * Toca so depois de a pessoa ter interagido com a pagina (regra dos
 * navegadores) e respeita a escolha dela (vc_som = "0" desliga).
 */
let ctx: AudioContext | null = null;
let ultimo = 0;

export function somLigado() {
  return typeof window !== "undefined" && localStorage.getItem("vc_som") !== "0";
}
export function ligarSom(on: boolean) {
  localStorage.setItem("vc_som", on ? "1" : "0");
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

/** Mensagem nova de cliente. No maximo uma a cada 1,2 s, pra rajada nao virar alarme. */
export function tocarChegada() {
  if (!somLigado()) return;
  const agora = Date.now();
  if (agora - ultimo < 1200) return;
  const c = contexto();
  if (!c || c.state !== "running") return;
  ultimo = agora;
  const t = c.currentTime + 0.01;
  sino(c, 1318.5, t, 0.16, 0.55); // E6
  sino(c, 1975.5, t + 0.13, 0.12, 0.7); // B6
}

/** Mensagem enviada: um toque curto e discreto, bem mais baixo. */
export function tocarEnvio() {
  if (!somLigado()) return;
  const c = contexto();
  if (!c || c.state !== "running") return;
  sino(c, 987.8, c.currentTime + 0.01, 0.05, 0.22); // B5
}

/** Chamar uma vez num toque qualquer: libera o audio no navegador. */
export function acordarSom() {
  contexto();
}
