import { useState } from "react";
import { Sparkles, FlaskConical, Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useGetStudio, useListEffects } from "@workspace/api-client-react";
import { Shell, PageTitle, ErrorCard } from "@/components/shell";
import { EffectTile } from "@/components/bits";
import { StagePreview } from "@/components/stage-preview";
import { Skeleton } from "@/components/ui/skeleton";
import { useEffectPlayer } from "@/hooks/use-effect-player";
import { useLiveFeed } from "@/hooks/use-live-feed";
import { useFireTest, useSaveStudio } from "@/hooks/use-studio-actions";
import { errMsg } from "@/lib/live";
import { cn } from "@/lib/utils";

const cats = ["All", "Love", "Celebration", "Energy"] as const;

export default function EffectsPage() {
  const studioQ = useGetStudio();
  const effectsQ = useListEffects();
  const studio = studioQ.data;
  const player = useEffectPlayer(effectsQ.data, studio, false);
  const feed = useLiveFeed(player.enqueue, !!studio);
  const test = useFireTest(feed.ingest);
  const { save, isPending } = useSaveStudio();
  const [cat, setCat] = useState<(typeof cats)[number]>("All");
  const [customEmoji, setCustomEmoji] = useState("");
  const ids = studio?.enabledEffectIds ?? [];
  const list = (effectsQ.data ?? []).filter((e) => cat === "All" || e.category === cat);

  const toggle = (id: string) => {
    if (isPending) return;
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    if (next.length > 32) return;
    save({ enabledEffectIds: next }).catch(() => undefined);
  };

  return (
    <Shell>
      <PageTitle kicker="Effects" title={<>Pick what your<br />chat can set off.</>}>
        Featured reactions with emoji-specific choreography, plus automatic bursts for other standard and TikTok emoji comments.
      </PageTitle>
      <p className="sticker mb-6 p-4 text-xs text-muted-foreground">
        Animated Rose, Red Heart, Fire, Party Popper, Clap, Laughing, Kissing, Heart Eyes, and Balloon artwork from{" "}
        <a className="font-semibold text-primary underline" href="https://googlefonts.github.io/noto-emoji-animation/" target="_blank" rel="noreferrer">Google’s Animated Noto Emoji</a>, licensed under{" "}
        <a className="font-semibold text-primary underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, served by{" "}
        <a className="font-semibold text-primary underline" href="https://animatemojis.com/license" target="_blank" rel="noreferrer">AnimatEmojis</a>. They load when needed; built-in effects remain as a fallback.
      </p>
      {studio && <section className="sticker mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Sparkles className="h-5 w-5 text-primary" />Other emojis, too</h2>
          <Switch checked={studio.otherEmojisEnabled} disabled={isPending} onCheckedChange={(value) => save({ otherEmojisEnabled: value }).catch(() => undefined)} aria-label="Animate other emojis" data-testid="switch-any-emoji" />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">When this is on, emojis outside the featured collection also create an animated burst. Keyboard emojis and supported TikTok emoji codes such as [heart], [congrat], and [smile] work too. Claps clap, kisses send lip marks and hearts, and laughter shakes with joy.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <input aria-label="Emoji to preview" value={customEmoji} maxLength={40} onChange={(event) => setCustomEmoji(event.target.value)} placeholder="Emoji or [heart]" className="h-11 min-w-0 basis-full flex-1 rounded-xl border-2 border-foreground bg-background px-3 text-lg sm:basis-0" data-testid="input-custom-emoji" />
          <button onClick={() => test.fire("emoji", customEmoji)} disabled={!customEmoji.trim() || test.testingId === "emoji"} className="press flex items-center gap-2 rounded-xl border-2 border-foreground bg-primary px-4 py-2 font-bold text-primary-foreground disabled:opacity-50" data-testid="button-test-custom-emoji">
            {test.testingId === "emoji" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />}Test emoji
          </button>
          <button onClick={() => save({ enabledEffectIds: (effectsQ.data ?? []).map((effect) => effect.id), otherEmojisEnabled: true }).catch(() => undefined)} disabled={isPending || !effectsQ.data} className="press rounded-xl border-2 border-foreground bg-accent px-4 py-2 font-bold disabled:opacity-50" data-testid="button-enable-all">Enable all</button>
        </div>
      </section>}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} data-testid={"filter-" + c.toLowerCase()}
            className={cn("press rounded-full border-2 border-foreground px-4 py-1.5 text-sm font-bold", cat === c ? "bg-foreground text-background" : "bg-card")}>{c}</button>
        ))}
        <span className="ml-auto font-mono text-xs text-muted-foreground" data-testid="text-enabled-count">{ids.length}/{effectsQ.data?.length ?? "—"} on</span>
      </div>
      {effectsQ.error || studioQ.error ? <ErrorCard message={errMsg(effectsQ.error || studioQ.error)} onRetry={() => { effectsQ.refetch(); studioQ.refetch(); }} /> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {effectsQ.isLoading || studioQ.isLoading
              ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-[1.25rem]" />)
              : list.map((e) => (
                  <EffectTile key={e.id} effect={e} enabled={ids.includes(e.id)} onToggle={() => toggle(e.id)} disabledToggle={ids.length >= 32 && !ids.includes(e.id)}
                    onTest={() => test.fire(e.id)} testing={test.testingId === e.id} />
                ))}
            {!effectsQ.isLoading && list.length === 0 && <p className="text-muted-foreground">No effects in this category yet.</p>}
          </div>
          <div className="hidden lg:block">
            <div className="sticky top-24">
              <StagePreview bursts={player.bursts} studio={studio} effects={effectsQ.data} className="aspect-[9/14]" />
              <p className="mt-3 text-center font-mono text-xs text-muted-foreground">Hit Test to preview here</p>
            </div>
          </div>
        </div>
      )}
      <div className="pointer-events-none fixed inset-0 z-40 lg:hidden"><div className="relative h-full w-full"><EffectOverlay player={player} show={studio?.showUsername ?? true} /></div></div>
    </Shell>
  );
}

import { EffectLayer } from "@/components/effect-layer";
function EffectOverlay({ player, show }: { player: ReturnType<typeof useEffectPlayer>; show: boolean }) {
  return <EffectLayer bursts={player.bursts} showUsername={show} />;
}
