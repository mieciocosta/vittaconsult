import "server-only";
import { spawn, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Conversor de midia (ffmpeg), herdado do VittaHub.
 *
 * O WhatsApp so entrega NOTA DE VOZ em OGG/OPUS MONO. O Chrome grava webm,
 * o Safari mp4: tudo vira ogg/opus aqui antes de subir pra Meta. Se nao der
 * pra converter, o audio NAO sai (mandar o original e o "Esse audio nao esta
 * disponivel" do lado do cliente).
 *
 * E o caminho de volta: o audio que o cliente manda vem em ogg, que o Safari
 * do iPhone nem sempre toca. A tela pede ?como=mp3 e o servidor converte.
 */

let binario: string | null = null;

async function testa(bin: string) {
  return new Promise<boolean>((ok) => execFile(/*turbopackIgnore: true*/ bin, ["-version"], { timeout: 8000 }, (e) => ok(!e)));
}

export async function acharFfmpeg() {
  if (binario) return binario;
  const candidatos = [process.env.FFMPEG_PATH, "ffmpeg", "/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg"].filter(Boolean) as string[];
  for (const c of candidatos) {
    if (c !== "ffmpeg" && !existsSync(c)) continue;
    if (await testa(c)) return (binario = c);
  }
  try {
    const mod = (await import("ffmpeg-static")) as unknown as { default?: string | null };
    const p = mod.default ?? (mod as unknown as string);
    if (typeof p === "string" && existsSync(p) && (await testa(p))) return (binario = p);
  } catch {
    /* sem o pacote */
  }
  throw new Error("ffmpeg não encontrado no servidor");
}

/** Roda o ffmpeg lendo de um ARQUIVO (o m4a do iPhone tem o indice no fim e falha por pipe). */
async function ffmpegArquivo(entrada: string, args: string[]) {
  const bin = await acharFfmpeg();
  return new Promise<Buffer>((resolve, reject) => {
    const ff = spawn(/*turbopackIgnore: true*/ bin, ["-loglevel", "error", "-i", entrada, ...args, "pipe:1"]);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const relogio = setTimeout(() => ff.kill("SIGKILL"), 90000);
    ff.stdout.on("data", (d) => out.push(d));
    ff.stderr.on("data", (d) => err.push(d));
    ff.on("error", (e) => {
      clearTimeout(relogio);
      reject(e);
    });
    ff.on("close", (code) => {
      clearTimeout(relogio);
      if (code === 0 && out.length) resolve(Buffer.concat(out));
      else reject(new Error(`ffmpeg ${code}: ${Buffer.concat(err).toString().slice(0, 160)}`));
    });
  });
}

async function comArquivo<T>(buf: Buffer, fn: (entrada: string, dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(tmpdir(), "vc-midia-"));
  try {
    const entrada = join(dir, "entrada");
    await writeFile(entrada, buf);
    return await fn(entrada, dir);
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** OggS + OpusHead com 1 canal = nota de voz que o WhatsApp aceita. */
export function ehNotaDeVoz(buf: Buffer) {
  if (!buf || buf.subarray(0, 4).toString() !== "OggS") return false;
  const i = buf.subarray(0, 200).indexOf("OpusHead");
  return i >= 0 && buf[i + 9] === 1;
}

/* Tratamento de voz do VittaHub (12/12): corta o silencio do comeco, o ronco
   grave (ar-condicionado), o chiado, e deixa o volume certo e igual do
   comeco ao fim. Regra fixa do ffmpeg, nao e IA. silenceremove ANTES do
   afftdn: na ordem inversa o ffmpeg cortava o audio inteiro. */
const FILTRO_VOZ =
  "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB,highpass=f=80,afftdn=nf=-28," +
  "loudnorm=I=-16:TP=-1.5:LRA=11,alimiter=limit=0.95";

async function duracaoSeg(arquivo: string) {
  const bin = await acharFfmpeg();
  return new Promise<number | null>((ok) =>
    execFile(/*turbopackIgnore: true*/ bin, ["-hide_banner", "-i", arquivo, "-f", "null", "-"], { timeout: 30000, maxBuffer: 4 * 1048576 }, (_e, _out, err) => {
      const m = [...String(err || "").matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop();
      ok(m ? +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]) : null);
    }),
  );
}

export const AVISO_AUDIO_FALHOU = "Áudio não enviado. Grave de novo ou mande por texto.";

/** Qualquer audio (webm, mp4, m4a, mp3, ogg) vira nota de voz ogg/opus mono, tratada. */
export async function paraNotaDeVoz(buf: Buffer): Promise<Buffer> {
  return comArquivo(buf, async (entrada, dir) => {
    try {
      const ogg = await ffmpegArquivo(entrada, ["-vn", "-map_metadata", "-1", "-af", FILTRO_VOZ, "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "48k", "-application", "voip", "-f", "ogg"]);
      const saida = join(dir, "saida.ogg");
      await writeFile(saida, ogg);
      const [dIn, dOut] = await Promise.all([duracaoSeg(entrada), duracaoSeg(saida)]);
      // so o silencio do comeco pode sair: perdeu mais de 3 s (ou metade) = algo errado
      const cortouDemais = dIn != null && dOut != null && (dIn - dOut > 3 || dOut < dIn * 0.5);
      if (ehNotaDeVoz(ogg) && ogg.length > 400 && !cortouDemais) return ogg;
    } catch (e) {
      console.warn("[vittaconsult] tratamento de voz:", String((e as Error).message).slice(0, 120));
    }
    if (ehNotaDeVoz(buf)) return buf;
    const simples = await ffmpegArquivo(entrada, ["-vn", "-map_metadata", "-1", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", "-f", "ogg"]);
    if (!ehNotaDeVoz(simples)) throw new Error("a conversão não gerou ogg/opus mono");
    return simples;
  });
}

/** Plano B do VittaHub (08/12): a Meta recusou a nota de voz, o mesmo audio sai como MP3. */
export async function paraMp3(buf: Buffer): Promise<Buffer> {
  return comArquivo(buf, async (entrada) => {
    const mp3 = await ffmpegArquivo(entrada, ["-vn", "-map_metadata", "-1", "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "96k", "-f", "mp3"]);
    if (mp3.length < 500) throw new Error("a conversão pra MP3 não gerou áudio");
    return mp3;
  });
}

/** A Meta so aceita foto em JPEG ou PNG: webp, gif e heic viram JPEG. */
export async function paraJpeg(buf: Buffer): Promise<Buffer> {
  return comArquivo(buf, (entrada) =>
    ffmpegArquivo(entrada, ["-frames:v", "1", "-vf", "scale='min(1600,iw)':-2", "-q:v", "3", "-f", "image2", "-c:v", "mjpeg"]),
  );
}

/** Video que nao e mp4 (webm gravado no computador) vira mp4 H.264, o que o WhatsApp aceita. */
export async function paraMp4(buf: Buffer): Promise<Buffer> {
  return comArquivo(buf, async (entrada, dir) => {
    const saida = join(dir, "saida.mp4");
    const bin = await acharFfmpeg();
    await new Promise<void>((ok, falha) =>
      execFile(
        /*turbopackIgnore: true*/ bin,
        ["-loglevel", "error", "-i", entrada, "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-vf", "scale='min(1280,iw)':-2", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", saida],
        { timeout: 180000 },
        (e) => (e ? falha(e) : ok()),
      ),
    );
    const { readFile } = await import("node:fs/promises");
    return readFile(saida);
  });
}

type EstadoConversor = { ok: boolean | null; erro: string | null; quando: string | null };
let estado: EstadoConversor = { ok: null, erro: null, quando: null };
export const estadoConversor = () => estado;

/** No boot: converte 1 s de tom de teste pra ter certeza de que o OPUS existe. */
export async function prepararConversor(): Promise<EstadoConversor> {
  try {
    const bin = await acharFfmpeg();
    const ogg = await new Promise<Buffer>((ok, falha) =>
      execFile(
        /*turbopackIgnore: true*/ bin,
        ["-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-f", "ogg", "pipe:1"],
        { encoding: "buffer", timeout: 20000, maxBuffer: 4 * 1048576 },
        (e, out, err) => (e ? falha(new Error(String(err || e.message).slice(0, 160))) : ok(out)),
      ),
    );
    if (!ehNotaDeVoz(ogg)) throw new Error("ffmpeg sem opus");
    estado = { ok: true, erro: null, quando: new Date().toISOString() };
  } catch (e) {
    estado = { ok: false, erro: String((e as Error).message).slice(0, 200), quando: new Date().toISOString() };
  }
  return estado;
}
