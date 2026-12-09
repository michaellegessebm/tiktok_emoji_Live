import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { getAnimatedEmojiUrl } from "@/lib/emoji-animations";

export function AnimatedEmoji({
  effectId,
  emoji,
  className,
  loading = "lazy",
}: {
  effectId: string;
  emoji: string;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const src = getAnimatedEmojiUrl(effectId);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center", className)} aria-hidden="true">
      {(!src || failed || !loaded) && <span className="leading-none">{emoji}</span>}
      {src && !failed && (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full object-contain",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </span>
  );
}
