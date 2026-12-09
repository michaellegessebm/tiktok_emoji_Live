import type { Effect } from "@workspace/api-client-react";

export type Motion = "rise" | "fall" | "burst" | "flame" | "clap" | "kiss" | "shake" | "spin";

export function motionFor(effect: Effect): Motion {
  const key = (effect.id + " " + effect.name).toLowerCase();
  if (/clap|applause/.test(key) || /👏/u.test(effect.emoji)) return "clap";
  if (/kiss/.test(key) || /[💋😘😗😙😚😽🫦]/u.test(effect.emoji)) return "kiss";
  if (/laugh|tears/.test(key) || /[😂🤣😆😹😭]/u.test(effect.emoji)) return "shake";
  if (/rose|petal|flower|snow|rain|leaf|money|cash/.test(key) || /[🌹🌸❄️🍂💸]/u.test(effect.emoji)) return "fall";
  if (/dance|royal|silly|spin/.test(key) || /[💃🕺👑🤪]/u.test(effect.emoji)) return "spin";
  if (/fire|flame|lit|bolt|zap|rocket|hype/.test(key) || /[\u{1F525}\u{26A1}\u{1F680}]/u.test(effect.emoji)) return "flame";
  if (effect.category === "Love") return "rise";
  if (effect.category === "Celebration") return "burst";
  return "flame";
}

export const motionLabel: Record<Motion, string> = {
  rise: "Floats up", fall: "Drifts down", burst: "Bursts out", flame: "Flickers up",
  clap: "Claps along", kiss: "Kisses & hearts", shake: "Shakes with joy", spin: "Spins around",
};

export const intensityCount = { low: 12, medium: 24, high: 40 } as const;

export interface Particle { id: string; emoji: string; style: Record<string, string>; }

export function makeParticles(motion: Motion, count: number, durationS: number, key: string, sourceEmoji: string): Particle[] {
  const out: Particle[] = [];
  const cx = 20 + Math.random() * 60, cy = 30 + Math.random() * 25;
  const kissEmojis = ["💋", "💕", "💖", "💋"];
  const laughEmojis = ["😂", "🤣", "😆", "😂"];
  for (let i = 0; i < count; i++) {
    const spread = durationS * 1000 * 0.35;
    const d = durationS * (0.55 + Math.random() * 0.4);
    let x = Math.random() * 92, dx = (Math.random() - 0.5) * 120, dy = 0;
    if (motion === "burst") {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const rad = 16 + Math.random() * 22;
      x = cx; dx = Math.cos(a) * rad * 4; dy = Math.sin(a) * rad * 4;
    }
    if (motion === "flame") x = 30 + Math.random() * 40 + (Math.random() - 0.5) * 30;
    if (motion === "clap") {
      x = 28 + Math.random() * 44;
      dx = (Math.random() - 0.5) * 38;
      dy = (Math.random() - 0.5) * 46;
    }
    if (motion === "kiss" || motion === "shake" || motion === "spin") {
      x = cx + (Math.random() - 0.5) * 38;
      dx = (Math.random() - 0.5) * 100;
      dy = motion === "kiss" ? -18 - Math.random() * 45 : (Math.random() - 0.5) * 70;
    }
    out.push({
      id: key + "-" + i,
      emoji: motion === "kiss" ? kissEmojis[i % kissEmojis.length] : motion === "shake" ? laughEmojis[i % laughEmojis.length] : sourceEmoji,
      style: {
        "--x": x + "%", "--y": cy + "%", "--dx": (motion === "burst" ? dx + "px" : dx + "px"),
        "--dy": dy + "px", "--r": Math.round((Math.random() - 0.5) * 220) + "deg",
        "--d": d.toFixed(2) + "s", "--delay": (motion === "burst" ? Math.random() * 120 : Math.random() * spread) + "ms",
        "--s": (motion === "burst" ? 22 + Math.random() * 22 : 26 + Math.random() * 30) + "px",
      },
    });
  }
  return out;
}

export function errMsg(err: unknown, fallback = "Something went wrong."): string {
  if (!err) return fallback;
  const e = err as { data?: { error?: string; message?: string } | null; message?: string; status?: number };
  const m = e.data?.error || e.data?.message || e.message;
  if (e.status === 0 || /fetch/i.test(m || "")) return "Can't reach the EmojiLive server. Check your connection and try again.";
  return m ? m.replace(/^HTTP \d+[^:]*:\s*/, "") : fallback;
}

let ctx: AudioContext | null = null;
export function unlockAudio(): boolean {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") void ctx.resume();
    return true;
  } catch { return false; }
}
export function audioReady() { return !!ctx && ctx.state === "running"; }

const tones: Record<Motion, number[]> = {
  rise: [523, 659, 784],
  fall: [784, 659, 523],
  burst: [392, 523, 784, 1046],
  flame: [220, 330, 440],
  clap: [523, 784, 1046],
  kiss: [659, 784, 1046, 784],
  shake: [392, 523, 392, 659],
  spin: [440, 659, 880, 659],
};
export function playChime(motion: Motion) {
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  tones[motion].forEach((f, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = motion === "flame" ? "triangle" : "sine";
    o.frequency.value = f;
    const t = now + i * 0.07;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(ctx!.destination);
    o.start(t); o.stop(t + 0.4);
  });
}
