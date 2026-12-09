export type MusicVisualizerStyle = "bars" | "wave" | "circular" | "pulse";

export const musicVisualizerStyles: { id: MusicVisualizerStyle; label: string }[] = [
  { id: "bars", label: "Spectrum bars" },
  { id: "wave", label: "Waveform" },
  { id: "circular", label: "Circular" },
  { id: "pulse", label: "Pulse rings" },
];

const STYLE_STORAGE_KEY = "emojilive-music-visualizer-style";
const COLOR_STORAGE_KEY = "emojilive-music-visualizer-colors";
const DEFAULT_COLORS = { primary: "#ff478f", accent: "#67e8f9" };

export type MusicVisualizerColors = typeof DEFAULT_COLORS;

export function loadMusicVisualizerStyle(): MusicVisualizerStyle {
  try {
    const saved = localStorage.getItem(STYLE_STORAGE_KEY);
    return musicVisualizerStyles.some((style) => style.id === saved) ? saved as MusicVisualizerStyle : "bars";
  } catch {
    return "bars";
  }
}

export function saveMusicVisualizerStyle(style: MusicVisualizerStyle) {
  try {
    localStorage.setItem(STYLE_STORAGE_KEY, style);
  } catch {
    // Keep the selected style for this Stage session if storage is unavailable.
  }
}

export function loadMusicVisualizerColors(): MusicVisualizerColors {
  try {
    const saved = localStorage.getItem(COLOR_STORAGE_KEY);
    if (!saved) return DEFAULT_COLORS;
    const colors = JSON.parse(saved) as Partial<MusicVisualizerColors>;
    return {
      primary: isHexColor(colors.primary) ? colors.primary : DEFAULT_COLORS.primary,
      accent: isHexColor(colors.accent) ? colors.accent : DEFAULT_COLORS.accent,
    };
  } catch {
    return DEFAULT_COLORS;
  }
}

export function saveMusicVisualizerColors(colors: MusicVisualizerColors) {
  try {
    localStorage.setItem(COLOR_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // Keep the selected colors for this Stage session if storage is unavailable.
  }
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
}

export type MusicAudioGraph = {
  context: AudioContext;
  analyser: AnalyserNode;
  gain: GainNode;
};

const audioGraphs = new WeakMap<HTMLAudioElement, MusicAudioGraph>();

export function connectMusicAnalyser(audio: HTMLAudioElement, volume: number): MusicAudioGraph | undefined {
  const existing = audioGraphs.get(audio);
  if (existing) {
    setMusicAudioVolume(audio, volume);
    return existing;
  }

  try {
    const Constructor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Constructor) return undefined;

    const context = new Constructor();
    const source = context.createMediaElementSource(audio);
    const analyser = context.createAnalyser();
    const gain = context.createGain();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;
    gain.gain.value = Math.max(0, Math.min(1, volume));
    source.connect(analyser);
    analyser.connect(gain);
    gain.connect(context.destination);
    audio.volume = 1;

    const graph = { context, analyser, gain };
    audioGraphs.set(audio, graph);
    return graph;
  } catch {
    return undefined;
  }
}

export function setMusicAudioVolume(audio: HTMLAudioElement, volume: number) {
  const graph = audioGraphs.get(audio);
  const level = Math.max(0, Math.min(1, volume));
  if (graph) {
    audio.volume = 1;
    graph.gain.gain.setTargetAtTime(level, graph.context.currentTime, 0.025);
  } else {
    audio.volume = level;
  }
}
