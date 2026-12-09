import { useEffect, useRef } from "react";
import type { MusicVisualizerColors, MusicVisualizerStyle } from "@/lib/music-visualizer";

export function MusicVisualizer({ analyser, style, colors }: { analyser: AnalyserNode; style: MusicVisualizerStyle; colors: MusicVisualizerColors }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    let frame = 0;
    let lastDraw = 0;
    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    const frequencies = new Uint8Array(analyser.frequencyBinCount);
    const waveform = new Uint8Array(analyser.fftSize);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const nextWidth = Math.round(width * pixelRatio);
      const nextHeight = Math.round(height * pixelRatio);
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      if (time - lastDraw < 30) return;
      lastDraw = time;
      analyser.getByteFrequencyData(frequencies);
      analyser.getByteTimeDomainData(waveform);
      context.clearRect(0, 0, width, height);

      const gradient = context.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, colors.primary);
      gradient.addColorStop(0.52, colors.accent);
      gradient.addColorStop(1, colors.primary);
      context.strokeStyle = gradient;
      context.fillStyle = gradient;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.shadowColor = colors.accent;
      context.shadowBlur = 14;

      if (style === "bars") {
        const count = 48;
        const slot = width / count;
        for (let index = 0; index < count; index++) {
          const ratio = index / count;
          const bin = Math.min(frequencies.length - 1, Math.floor(ratio * ratio * frequencies.length * 0.8));
          const level = frequencies[bin] / 255;
          const barHeight = Math.max(3, level * height * 0.9);
          const barWidth = slot * 0.62;
          context.globalAlpha = 0.45 + level * 0.55;
          context.beginPath();
          context.roundRect(index * slot + (slot - barWidth) / 2, height - barHeight, barWidth, barHeight, barWidth / 2);
          context.fill();
        }
      } else if (style === "wave") {
        context.globalAlpha = 0.95;
        context.lineWidth = 3;
        context.beginPath();
        for (let index = 0; index < waveform.length; index++) {
          const x = (index / (waveform.length - 1)) * width;
          const y = height / 2 + ((waveform[index] - 128) / 128) * height * 0.42;
          if (index === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.stroke();
        context.globalAlpha = 0.28;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(0, height / 2);
        context.lineTo(width, height / 2);
        context.stroke();
      } else {
        let total = 0;
        const sampleCount = Math.min(96, frequencies.length);
        for (let index = 0; index < sampleCount; index++) total += frequencies[index];
        const energy = total / Math.max(1, sampleCount) / 255;
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(width, height) * (style === "pulse" ? 0.15 + energy * 0.12 : 0.27);

        if (style === "circular") {
          const count = 72;
          context.lineWidth = Math.max(2, Math.min(width, height) * 0.013);
          for (let index = 0; index < count; index++) {
            const bin = Math.min(frequencies.length - 1, Math.floor((index / count) ** 2 * frequencies.length * 0.72));
            const level = frequencies[bin] / 255;
            const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
            const inner = radius;
            const outer = inner + 5 + level * radius * 0.9;
            context.globalAlpha = 0.4 + level * 0.6;
            context.beginPath();
            context.moveTo(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner);
            context.lineTo(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer);
            context.stroke();
          }
        } else {
          context.lineWidth = 3;
          for (let ring = 0; ring < 4; ring++) {
            const ringRadius = radius + ring * Math.min(width, height) * 0.095;
            context.globalAlpha = Math.max(0.16, 0.72 - ring * 0.14 - energy * 0.12);
            context.beginPath();
            context.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
            context.stroke();
          }
          context.globalAlpha = 0.9;
          context.font = `700 ${Math.max(18, Math.min(width, height) * 0.18)}px system-ui, sans-serif`;
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText("♪", centerX, centerY);
        }
      }

      context.globalAlpha = 1;
      context.shadowBlur = 0;
    };

    resize();
    window.addEventListener("resize", resize);
    frame = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [analyser, style, colors.primary, colors.accent]);

  const label = style === "bars" ? "Spectrum bars" : style === "wave" ? "Waveform" : style === "circular" ? "Circular spectrum" : "Pulse rings";
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`Music visualizer: ${label}`}
      className="h-full w-full"
      data-testid={`stage-music-visualizer-${style}`}
    />
  );
}
