import { useState } from "react";
import type { Burst } from "@/hooks/use-effect-player";
import { AnimatedEmoji } from "@/components/animated-emoji";
import { getGiftVideoAnimation } from "@/lib/gift-animation";

export function EffectLayer({ bursts, showUsername }: { bursts: Burst[]; showUsername: boolean }) {
  const latestVideoKeyBySource = bursts.reduce<Record<string, string>>((latest, burst) => {
    const animation = getGiftVideoAnimation(burst.effect);
    if (animation) latest[animation.src] = burst.key;
    return latest;
  }, {});

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" data-testid="layer-effects">
      {bursts.map((b) => {
        const animation = getGiftVideoAnimation(b.effect);
        const isLatestVideo = animation && b.key === latestVideoKeyBySource[animation.src];

        return (
          <div key={b.key} className="absolute inset-0">
            {animation ? (
              isLatestVideo && <GiftAnimationVideo burst={b} animation={animation} />
            ) : (
              <EmojiBurstArt burst={b} />
            )}
            {showUsername && (!animation || isLatestVideo) && (
            <div className="tag-pop absolute left-1/2 top-[14%] flex items-center gap-2 whitespace-nowrap rounded-full border-2 border-white/80 px-4 py-1.5 text-sm font-semibold text-white shadow-lg"
              style={{ background: b.effect.color, ["--d" as string]: b.duration + "s" } as React.CSSProperties}>
              <span className="text-lg leading-none">{b.effect.emoji}</span>
              <span>@{b.username}</span>
              {b.source === "test" && <span className="rounded-full bg-white/25 px-2 font-mono text-[10px] uppercase tracking-wider">test</span>}
              {b.source === "demo" && <span className="rounded-full bg-white/30 px-2 font-mono text-[10px] uppercase tracking-wider">demo gift</span>}
            </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function GiftAnimationVideo({
  burst,
  animation,
}: {
  burst: Burst;
  animation: NonNullable<ReturnType<typeof getGiftVideoAnimation>>;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <EmojiBurstArt burst={burst} />;

  return (
    <video
      src={`${import.meta.env.BASE_URL}${animation.src}`}
      autoPlay
      muted
      playsInline
      preload="auto"
      onError={() => setFailed(true)}
      aria-label={`${animation.label} animation from @${burst.username}`}
      data-testid={`video-${animation.id}-gift-animation`}
      className="absolute inset-0 h-full w-full object-contain opacity-100 mix-blend-normal"
    />
  );
}

function EmojiBurstArt({ burst }: { burst: Burst }) {
  return (
    <div className="absolute inset-0">
      <div className={"effect-hero motion-" + burst.motion} style={{ "--effect-color": burst.effect.color, "--effect-duration": burst.duration + "s" } as React.CSSProperties} aria-hidden="true">
        <AnimatedEmoji effectId={burst.effect.id} emoji={burst.effect.emoji} className="h-full w-full" loading="eager" />
      </div>
      {burst.particles.map((particle) => (
        <span key={particle.id} className={"ptcl m-" + burst.motion} style={{ ...(particle.style as React.CSSProperties), filter: "drop-shadow(0 4px 10px " + burst.effect.color + "66)" }}>
          {particle.emoji}
        </span>
      ))}
    </div>
  );
}
