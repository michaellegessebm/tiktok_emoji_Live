import { formatDistanceToNowStrict } from "date-fns";
import { FlaskConical, Radio, Loader2, WifiOff, AlertTriangle, Play, Coins, MessageCircle } from "lucide-react";
import type { Connection, Effect, LiveEvent } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { motionFor, motionLabel } from "@/lib/live";
import { AnimatedEmoji } from "@/components/animated-emoji";

export function StatusPill({ connection, className }: { connection?: Connection; className?: string }) {
  const s = connection?.status ?? "disconnected";
  const map = {
    connected: { label: "Connected to LIVE", cls: "bg-accent text-accent-foreground", icon: <span className="live-dot h-2 w-2 rounded-full bg-primary" /> },
    connecting: { label: "Connecting", cls: "bg-amber-200 text-foreground", icon: <Loader2 className="h-3.5 w-3.5 animate-spin" /> },
    error: { label: "Connection problem", cls: "bg-primary text-primary-foreground", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
    disconnected: { label: "Not connected", cls: "bg-muted text-muted-foreground", icon: <WifiOff className="h-3.5 w-3.5" /> },
  }[s];
  return (
    <span data-testid="status-connection" className={cn("inline-flex items-center gap-1.5 rounded-full border-2 border-foreground px-3 py-1 text-xs font-semibold", map.cls, className)}>
      {map.icon}{map.label}
    </span>
  );
}

export function SourceBadge({ source }: { source: string }) {
  return source === "demo" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/40 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-foreground"><Coins className="h-3 w-3" />Demo gift</span>
  ) : source === "test" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-secondary"><FlaskConical className="h-3 w-3" />Test</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary"><Radio className="h-3 w-3" />Live</span>
  );
}

export function ActivityList({ events, effects }: { events: LiveEvent[]; effects?: Effect[] }) {
  if (!events.length)
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-foreground/25 px-6 py-10 text-center" data-testid="empty-activity">
        <Radio className="h-7 w-7 text-muted-foreground" />
        <p className="font-semibold">Quiet in here.</p>
        <p className="max-w-xs text-sm text-muted-foreground">Fire a test effect, or connect to your LIVE. Matching viewer comments land here as they happen.</p>
      </div>
    );
  return (
    <ul className="divide-y-2 divide-dashed divide-foreground/10">
      {events.map((e) => {
        const fx = effects?.find((f) => f.id === e.effectId);
        return (
          <li key={e.id} className="rise-in flex items-center gap-3 py-2.5" data-testid={"row-event-" + e.id}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: (fx?.color ?? "#a78bfa") + "22" }}>{e.effectId === "chat" ? <MessageCircle className="h-5 w-5" /> : e.emoji ?? fx?.emoji ?? "?"}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2"><span className="truncate font-semibold">@{e.username}</span><SourceBadge source={e.source} /></div>
              <p className="truncate text-sm text-muted-foreground">{e.comment || fx?.name}</p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatDistanceToNowStrict(new Date(e.createdAt))}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function EffectTile({ effect, enabled, onToggle, onTest, testing, disabledToggle }: {
  effect: Effect; enabled: boolean; onToggle?: () => void; onTest?: () => void; testing?: boolean; disabledToggle?: boolean;
}) {
  return (
    <div className={cn("sticker relative flex flex-col gap-3 p-4 transition-colors", !enabled && "bg-muted/60")} data-testid={"card-effect-" + effect.id}>
      <div className="flex items-start justify-between gap-2">
        <span className={cn("grid h-14 w-14 place-items-center rounded-2xl border-2 border-foreground", enabled && "wiggle")} key={String(enabled)} style={{ background: effect.color + (enabled ? "55" : "18") }}>
          <AnimatedEmoji effectId={effect.id} emoji={effect.emoji} className="h-10 w-10 text-3xl" />
        </span>
        {onToggle && (
          <button type="button" onClick={onToggle} disabled={disabledToggle && !enabled} data-testid={"toggle-effect-" + effect.id}
            className={cn("press rounded-full border-2 border-foreground px-3 py-1 text-xs font-bold disabled:opacity-40", enabled ? "bg-foreground text-background" : "bg-card")}>
            {enabled ? "On" : "Off"}
          </button>
        )}
      </div>
      <div>
        <h3 className="text-lg font-extrabold leading-tight">{effect.name}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{effect.description}</p>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{effect.category} / {motionLabel[motionFor(effect)]}</span>
        {onTest && (
          <button type="button" onClick={onTest} disabled={testing} data-testid={"button-test-" + effect.id}
            className="press inline-flex items-center gap-1 rounded-full border-2 border-foreground bg-accent px-3 py-1 text-xs font-bold disabled:opacity-50">
            {testing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}Test
          </button>
        )}
      </div>
    </div>
  );
}
