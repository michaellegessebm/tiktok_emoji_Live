import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetStudio, useListEffects, useConnectLive, useDisconnectLive, getGetStudioQueryKey, type Connection, type Studio } from "@workspace/api-client-react";
import { AtSign, Link2, Unplug, Loader2, MonitorPlay, Volume2, VolumeX, ArrowRight, FlaskConical } from "lucide-react";
import { Shell, ErrorCard } from "@/components/shell";
import { StatusPill, ActivityList } from "@/components/bits";
import { StagePreview } from "@/components/stage-preview";
import { Skeleton } from "@/components/ui/skeleton";
import { useLiveFeed } from "@/hooks/use-live-feed";
import { useEffectPlayer } from "@/hooks/use-effect-player";
import { useFireTest, useSaveStudio } from "@/hooks/use-studio-actions";
import { useToast } from "@/hooks/use-toast";
import { errMsg, unlockAudio } from "@/lib/live";

export default function StudioPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const studioQ = useGetStudio();
  const effectsQ = useListEffects();
  const studio = studioQ.data;
  const [armed, setArmed] = useState(false);
  const player = useEffectPlayer(effectsQ.data, studio, armed && !!studio?.soundEnabled);
  const feed = useLiveFeed(player.enqueue, !!studio);
  const test = useFireTest(feed.ingest);
  const { save, isPending: saving } = useSaveStudio();
  const connect = useConnectLive();
  const disconnect = useDisconnectLive();
  const [username, setUsername] = useState("");
  const init = useRef(false);
  const lastTry = useRef(0);
  useEffect(() => { if (studio && !init.current) { init.current = true; setUsername(studio.username); } }, [studio]);

  const connection = feed.connection ?? studio?.connection;
  const patchConn = (c: Connection) => qc.setQueryData<Studio>(getGetStudioQueryKey(), (s) => (s ? { ...s, connection: c } : s));
  const clean = username.trim().replace(/^@/, "");
  const valid = /^[A-Za-z0-9_.]{1,24}$/.test(clean);

  const onConnect = async () => {
    if (!valid || connect.isPending) return;
    const wait = 15000 - (Date.now() - lastTry.current);
    if (wait > 0) { toast({ title: "Hang on a moment", description: "Try again in " + Math.ceil(wait / 1000) + "s so TikTok doesn't rate-limit you." }); return; }
    lastTry.current = Date.now();
    try {
      if (clean !== studio?.username) await save({ username: clean });
      connect.mutate(undefined, {
        onSuccess: (c) => {
          patchConn(c);
          if (c.status === "error") toast({ title: "Couldn't reach that LIVE", description: c.message, variant: "destructive" });
          else toast({ title: c.status === "connected" ? "Connected" : "Connecting", description: c.message });
        },
        onError: (e) => toast({ title: "Connection failed", description: errMsg(e), variant: "destructive" }),
      });
    } catch { /* toast already shown */ }
  };
  const onDisconnect = () => disconnect.mutate(undefined, { onSuccess: patchConn, onError: (e) => toast({ title: "Couldn't disconnect", description: errMsg(e), variant: "destructive" }) });

  const live = connection?.status === "connected" || connection?.status === "connecting";
  const enabled = (effectsQ.data ?? []).filter((e) => studio?.enabledEffectIds.includes(e.id));

  if (studioQ.error) return <Shell><ErrorCard message={errMsg(studioQ.error)} onRetry={() => studioQ.refetch()} /></Shell>;

  return (
    <Shell>
      <section className="rise-in mb-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">Your studio</p>
        <h1 className="mt-1 text-[2.6rem] font-extrabold leading-[0.92] tracking-tight md:text-6xl">
          Comments in.<br /><span className="relative inline-block">Confetti out.<span className="absolute -bottom-1 left-0 -z-10 h-3 w-full -rotate-1 bg-accent" /></span>
        </h1>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-6">
          <div className="sticker rise-in p-5" style={{ animationDelay: ".05s" }}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold"><span className="mr-2 font-mono text-primary">01</span>Your TikTok username</h2>
              {studioQ.isLoading ? <Skeleton className="h-6 w-28 rounded-full" /> : <StatusPill connection={connection} />}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="flex flex-1 items-center gap-2 rounded-xl border-2 border-foreground bg-background px-3 focus-within:ring-4 focus-within:ring-primary/25">
                <AtSign className="h-4 w-4 text-muted-foreground" />
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="yourhandle" maxLength={25} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  data-testid="input-username" className="h-12 w-full bg-transparent text-lg font-semibold outline-none placeholder:text-muted-foreground/60" />
              </label>
              {live ? (
                <button onClick={onDisconnect} disabled={disconnect.isPending} data-testid="button-disconnect" className="press inline-flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-card px-5 font-bold shadow-[3px_3px_0_hsl(var(--ink))]">
                  {disconnect.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unplug className="h-4 w-4" />}Disconnect
                </button>
              ) : (
                <button onClick={onConnect} disabled={!valid || connect.isPending || saving} data-testid="button-connect" className="press inline-flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary px-5 font-bold text-primary-foreground shadow-[3px_3px_0_hsl(var(--ink))] disabled:opacity-50">
                  {connect.isPending || saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}Connect
                </button>
              )}
            </div>
            <p className="mt-3 text-sm text-muted-foreground" data-testid="text-connection-message">
              {username && !valid ? "Letters, numbers, underscores and dots only (max 24)." : connection?.message || "You need to be LIVE on TikTok for comments to come through. No password, ever."}
            </p>
          </div>

          <div className="sticker rise-in p-5" style={{ animationDelay: ".1s" }}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold"><span className="mr-2 font-mono text-primary">02</span>Test your effects</h2>
              <Link href="/effects" data-testid="link-choose-effects" className="inline-flex items-center gap-1 text-sm font-bold text-primary">Choose <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <p className="mb-3 text-sm text-muted-foreground">Tests are labelled TEST everywhere and work without TikTok. Viewers trigger the same effects by commenting the emoji.</p>
            {effectsQ.isLoading || studioQ.isLoading ? (
              <div className="grid grid-cols-4 gap-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
            ) : enabled.length === 0 ? (
              <Link href="/effects" className="block rounded-2xl border-2 border-dashed border-foreground/30 p-6 text-center font-semibold" data-testid="link-empty-effects">No effects switched on yet. Pick a few.</Link>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-4">
                {enabled.map((e) => (
                  <button key={e.id} onClick={() => test.fire(e.id)} disabled={test.testingId === e.id} data-testid={"button-quicktest-" + e.id}
                    className="press group flex flex-col items-center gap-1 rounded-2xl border-2 border-foreground py-3 shadow-[3px_3px_0_hsl(var(--ink))]" style={{ background: e.color + "33" }}>
                    <span className="text-3xl transition-transform group-hover:scale-125">{e.emoji}</span>
                    <span className="flex items-center gap-1 text-[11px] font-bold">{test.testingId === e.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <FlaskConical className="h-3 w-3" />}{e.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sticker rise-in p-5" style={{ animationDelay: ".15s" }}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Recent activity</h2>
            <span className="font-mono text-xs text-muted-foreground" data-testid="text-counts">{feed.chatCount} comments / {feed.liveCount} effects / {feed.testCount} tests</span>
            </div>
            {feed.error && <p className="mb-2 rounded-lg bg-primary/10 px-3 py-2 text-sm">{errMsg(feed.error)}</p>}
            {connection?.status === "connected" && <p className="mb-3 rounded-xl border border-foreground/15 bg-accent/20 px-3 py-2 text-sm" data-testid="text-chat-diagnostics">
              {feed.chatCount === 0
                ? "Connected to the LIVE, but no new comments have reached EmojiLive yet. Ask a viewer to send an emoji now. If this stays at 0, the TikTok comment feed is not delivering messages."
                : feed.liveCount === 0
                  ? "Chat is arriving. No effect has matched yet—ask a viewer to send an enabled emoji, or enable other emojis in Effects."
                  : "Comments are reaching EmojiLive. Open Stage and keep it visible while TikTok shares your screen. The cooldown limits how often effects play."}
            </p>}
            {feed.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div> : <ActivityList events={feed.events.slice(0, 12)} effects={effectsQ.data} />}
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <StagePreview bursts={player.bursts} studio={studio} effects={effectsQ.data} className="aspect-[9/14] w-full sm:aspect-[4/5]" />
          <div className="flex gap-3">
            <Link href="/stage" data-testid="link-open-stage" className="press flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-foreground bg-foreground py-3.5 font-bold text-background shadow-[4px_4px_0_hsl(var(--primary))]">
              <MonitorPlay className="h-5 w-5" /><span className="font-mono text-primary">03</span> Open stage to screen-share
            </Link>
            {studio?.soundEnabled && (
              <button onClick={() => { if (!armed) unlockAudio(); setArmed(!armed); }} data-testid="button-sound" aria-label="Toggle preview sound"
                className="press grid w-14 place-items-center rounded-2xl border-2 border-foreground bg-card shadow-[3px_3px_0_hsl(var(--ink))]">
                {armed ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              </button>
            )}
          </div>
          {player.dropped > 0 && <p className="text-center font-mono text-xs text-muted-foreground">{player.dropped} effects skipped to keep your phone smooth</p>}
        </div>
      </div>
    </Shell>
  );
}
