import type { Effect, Studio } from "@workspace/api-client-react";
import type { Burst } from "@/hooks/use-effect-player";
import { EffectLayer } from "@/components/effect-layer";
import { cn } from "@/lib/utils";
import { useStageMedia } from "@/hooks/use-stage-media";

export function StagePreview({ bursts, studio, effects, className }: { bursts: Burst[]; studio?: Studio; effects?: Effect[]; className?: string }) {
  const bg = studio?.background ?? "midnight";
  const media = useStageMedia();
  const enabled = (effects ?? []).filter((e) => studio?.enabledEffectIds.includes(e.id));
  return (
    <div className={cn("relative overflow-hidden rounded-[1.5rem] border-2 border-foreground shadow-[5px_5px_0_hsl(var(--ink))]", bg === "transparent" ? "stage-checker" : "stage-" + bg, className)} data-testid="preview-stage">
      {media.url && media.currentItem?.kind === "image" && <img key={media.currentItem.id} src={media.url} alt="" className="absolute inset-0 h-full w-full object-cover" data-testid="preview-stage-image" />}
      {media.url && media.currentItem?.kind === "video" && <video key={media.currentItem.id} src={media.url} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" onEnded={media.next} data-testid="preview-stage-video" />}
      {bursts.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white/80">
          <div className="flex gap-3">
            {(enabled.length ? enabled : effects ?? []).slice(0, 4).map((e, i) => (
              <span key={e.id} className="idle-float text-4xl opacity-60" style={{ animationDelay: i * 0.4 + "s" }}>{e.emoji}</span>
            ))}
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/60">Example look / waiting for activity</p>
        </div>
      )}
      <EffectLayer bursts={bursts} showUsername={studio?.showUsername ?? true} />
    </div>
  );
}
