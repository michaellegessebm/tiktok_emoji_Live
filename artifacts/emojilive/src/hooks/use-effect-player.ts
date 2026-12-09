import { useCallback, useEffect, useRef, useState } from "react";
import type { Effect, LiveEvent, Studio } from "@workspace/api-client-react";
import { intensityCount, makeParticles, motionFor, playChime, type Motion, type Particle } from "@/lib/live";
import { getGiftVideoAnimation } from "@/lib/gift-animation";

export interface Burst { key: string; effect: Effect; motion: Motion; username: string; source: string; particles: Particle[]; duration: number; }

const MAX_ACTIVE = 3;
const MAX_PENDING = 8;

export function useEffectPlayer(effects: Effect[] | undefined, studio: Studio | undefined, soundOn: boolean) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const pending = useRef<LiveEvent[]>([]);
  const active = useRef(0);
  const cfg = useRef({ effects, studio, soundOn });
  cfg.current = { effects, studio, soundOn };
  const [dropped, setDropped] = useState(0);

  const start = useCallback((ev: LiveEvent) => {
    const { effects: fx, studio: st, soundOn: snd } = cfg.current;
    const effect = fx?.find((f) => f.id === ev.effectId) ?? (
      ev.effectId === "emoji" && ev.emoji
        ? { id: "emoji", emoji: ev.emoji, name: "Emoji Burst", description: "Your chat comes to life.", category: "Celebration" as const, color: "#a78bfa" }
        : undefined
    );
    if (!effect) return false;
    const duration = getGiftVideoAnimation(effect)?.duration ?? st?.duration ?? 4;
    const motion = motionFor(effect);
    const key = "b" + ev.id + "-" + Math.random().toString(36).slice(2, 6);
    const particles = makeParticles(motion, intensityCount[st?.intensity ?? "medium"], duration, key, effect.emoji);
    active.current++;
    setBursts((b) => [...b, { key, effect, motion, username: ev.username, source: ev.source, particles, duration }]);
    if (snd) playChime(motion);
    window.setTimeout(() => {
      setBursts((b) => b.filter((x) => x.key !== key));
      active.current--;
      const next = pending.current.shift();
      if (next) start(next);
    }, duration * 1000 + 400);
    return true;
  }, []);

  const enqueue = useCallback((ev: LiveEvent) => {
    if (active.current < MAX_ACTIVE) { start(ev); return; }
    pending.current.push(ev);
    if (pending.current.length > MAX_PENDING) { pending.current.shift(); setDropped((d) => d + 1); }
  }, [start]);

  useEffect(() => () => { pending.current = []; }, []);
  return { bursts, enqueue, dropped };
}
