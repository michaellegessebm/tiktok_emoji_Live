import { useEffect, useState } from "react";

const STORAGE_KEY = "emojilive-stage-overlays";

export type StageTextAnimation = "pop" | "bounce" | "slide" | "pulse" | "type";

export type StageTextItem = {
  id: string;
  text: string;
  animation: StageTextAnimation;
  x: number;
  y: number;
};

export type StageOverlaySettings = {
  texts: StageTextItem[];
  intervalSeconds: number;
  displaySeconds: number;
};

const DEFAULT_SETTINGS: StageOverlaySettings = {
  texts: [],
  intervalSeconds: 20,
  displaySeconds: 6,
};

function loadSettings(): StageOverlaySettings {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<StageOverlaySettings> | null;
    if (!value) return DEFAULT_SETTINGS;
    const texts = Array.isArray(value.texts) ? value.texts.slice(0, 5).filter((item): item is StageTextItem =>
      !!item && typeof item.id === "string" && typeof item.text === "string"
      && ["pop", "bounce", "slide", "pulse", "type"].includes(item.animation)
      && Number.isFinite(item.x) && Number.isFinite(item.y),
    ).map((item) => ({
      ...item,
      text: item.text.slice(0, 80),
      x: Math.max(5, Math.min(95, item.x)),
      y: Math.max(8, Math.min(92, item.y)),
    })) : [];
    return {
      texts,
      intervalSeconds: Number.isFinite(value.intervalSeconds) ? Math.max(5, Math.min(60, value.intervalSeconds!)) : 20,
      displaySeconds: Number.isFinite(value.displaySeconds) ? Math.max(2, Math.min(20, value.displaySeconds!)) : 6,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useStageOverlaySettings() {
  const [settings, setSettings] = useState<StageOverlaySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    setSettings(loadSettings());
  }, []);

  const update = (next: StageOverlaySettings | ((current: StageOverlaySettings) => StageOverlaySettings)) => {
    setSettings((current) => {
      const value = typeof next === "function" ? next(current) : next;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      } catch {
        // Settings are small; if storage is unavailable, keep them for this page session.
      }
      return value;
    });
  };

  return { settings, update };
}
