import { useEffect, useRef, useState } from "react";
import { useGetStudio, type StudioInput } from "@workspace/api-client-react";
import { Save, Loader2, Info, ImagePlus, Trash2, Video, Image as ImageIcon, Plus, Music2 } from "lucide-react";
import { Shell, PageTitle, ErrorCard } from "@/components/shell";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useSaveStudio } from "@/hooks/use-studio-actions";
import { errMsg } from "@/lib/live";
import { cn } from "@/lib/utils";
import { clearStageMedia, removeStageMediaItem, saveStageMedia, updateStageMediaEnabled } from "@/lib/stage-media";
import { useStageMedia } from "@/hooks/use-stage-media";
import { useStageAudio } from "@/hooks/use-stage-audio";
import { removeStageAudioTrack, saveStageAudio } from "@/lib/stage-audio";
import { useToast } from "@/hooks/use-toast";
import { useStageOverlaySettings, type StageTextAnimation } from "@/lib/stage-overlays";

type Form = Required<Omit<StudioInput, "username" | "enabledEffectIds">>;

function Row({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b-2 border-dashed border-foreground/10 py-5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-sm"><p className="font-extrabold">{label}</p><p className="text-sm text-muted-foreground">{hint}</p></div>
      <div className="sm:w-72">{children}</div>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange, id }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; id: string }) {
  return (
    <div className="grid rounded-xl border-2 border-foreground bg-muted p-1" style={{ gridTemplateColumns: "repeat(" + options.length + ",1fr)" }}>
      {options.map((o) => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)} data-testid={"seg-" + id + "-" + o.v}
          className={cn("rounded-lg py-2 text-sm font-bold transition-all", value === o.v ? "bg-foreground text-background shadow" : "text-muted-foreground hover:text-foreground")}>{o.l}</button>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const q = useGetStudio();
  const { save, isPending } = useSaveStudio();
  const media = useStageMedia();
  const music = useStageAudio();
  const stageText = useStageOverlaySettings();
  const { toast } = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [newText, setNewText] = useState("");
  const init = useRef(false);
  useEffect(() => {
    const s = q.data;
    if (s && !init.current) {
      init.current = true;
      setForm({ duration: s.duration, intensity: s.intensity, soundEnabled: s.soundEnabled, showUsername: s.showUsername, background: s.background, cooldown: s.cooldown, otherEmojisEnabled: s.otherEmojisEnabled });
    }
  }, [q.data]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const s = q.data;
  const dirty = !!form && !!s && (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== s[k]);
  const onMediaChange = async (files: File[]) => {
    if (!files.length) return;
    if ((media.record?.items.length ?? 0) + files.length > 12) {
      toast({ title: "Playlist is full", description: "A Stage playlist can contain up to 12 files.", variant: "destructive" });
      return;
    }
    const invalid = files.find((file) => {
      const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : null;
      return !kind || file.size > (kind === "image" ? 12 : 40) * 1024 * 1024;
    });
    if (invalid) {
      const kind = invalid.type.startsWith("image/") ? "image" : invalid.type.startsWith("video/") ? "video" : null;
      toast({
        title: !kind ? "Choose images or videos" : "File is too large",
        description: !kind ? "Supported types depend on your browser; MP4, WebM, JPG and PNG work on most phones." : `${kind === "image" ? "Images" : "Videos"} must be no larger than ${kind === "image" ? "12 MB" : "40 MB"} each.`,
        variant: "destructive",
      });
      return;
    }
    const currentBytes = media.record?.items.reduce((total, item) => total + item.blob.size, 0) ?? 0;
    const addedBytes = files.reduce((total, file) => total + file.size, 0);
    if (currentBytes + addedBytes > 200 * 1024 * 1024) {
      toast({ title: "Playlist uses too much storage", description: "Keep the total playlist under 200 MB for reliable playback on a phone.", variant: "destructive" });
      return;
    }
    try {
      await saveStageMedia(files);
      media.refresh();
      toast({ title: "Playlist updated", description: `${files.length} ${files.length === 1 ? "file was" : "files were"} added and will play on Stage.` });
    } catch (error) {
      toast({ title: "Couldn't save the background", description: error instanceof Error ? error.message : "Check available storage on this device.", variant: "destructive" });
    }
  };
  const onMusicChange = async (files: File[]) => {
    if (!files.length) return;
    if ((music.tracks.length + files.length) > 20) {
      toast({ title: "Music playlist is full", description: "A Stage playlist can contain up to 20 tracks.", variant: "destructive" });
      return;
    }
    const audioFile = (file: File) =>
      file.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i.test(file.name);
    const invalid = files.find((file) => !audioFile(file) || file.size > 20 * 1024 * 1024);
    if (invalid) {
      toast({
        title: !audioFile(invalid) ? "Choose audio files" : "Music file is too large",
        description: !audioFile(invalid) ? "Choose MP3, M4A, AAC, WAV, OGG or another supported audio file." : "Each music track must be no larger than 20 MB.",
        variant: "destructive",
      });
      return;
    }
    const currentBytes = music.tracks.reduce((total, track) => total + track.blob.size, 0);
    const addedBytes = files.reduce((total, file) => total + file.size, 0);
    if (currentBytes + addedBytes > 100 * 1024 * 1024) {
      toast({ title: "Music playlist uses too much storage", description: "Keep the total music playlist under 100 MB for reliable playback on a phone.", variant: "destructive" });
      return;
    }
    try {
      await saveStageAudio(files);
      music.refresh();
      toast({ title: "Music added", description: `${files.length} ${files.length === 1 ? "track is" : "tracks are"} ready to play on Stage.` });
    } catch (error) {
      toast({ title: "Couldn't save the music", description: error instanceof Error ? error.message : "Check available storage on this device.", variant: "destructive" });
    }
  };
  const removeMusicTrack = async (id: string) => {
    try {
      await removeStageAudioTrack(id);
      music.refresh();
      toast({ title: "Track removed" });
    } catch (error) {
      toast({ title: "Couldn't remove this track", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
  };
  const disableCustomMedia = async () => {
    try {
      await updateStageMediaEnabled(false);
      media.refresh();
      toast({ title: "Built-in background selected" });
    } catch (error) {
      toast({ title: "Couldn't change the background", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
  };
  const enableCustomMedia = async () => {
    try {
      await updateStageMediaEnabled(true);
      media.refresh();
    } catch (error) {
      toast({ title: "Couldn't enable this background", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
  };
  const removeCustomMedia = async () => {
    try {
      await clearStageMedia();
      media.refresh();
      toast({ title: "Slideshow cleared" });
    } catch (error) {
      toast({ title: "Couldn't remove the background", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
  };
  const removeMediaItem = async (id: string) => {
    try {
      await removeStageMediaItem(id);
      media.refresh();
      toast({ title: "Playlist updated" });
    } catch (error) {
      toast({ title: "Couldn't remove this file", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
  };
  const addStageText = () => {
    const text = newText.trim();
    if (!text || stageText.settings.texts.length >= 5) return;
    stageText.update((current) => ({
      ...current,
      texts: [...current.texts, {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: text.slice(0, 80),
        animation: "pop",
        x: 50,
        y: 34,
      }],
    }));
    setNewText("");
  };
  const updateStageText = (id: string, patch: { text?: string; animation?: StageTextAnimation; x?: number; y?: number }) => {
    stageText.update((current) => ({
      ...current,
      texts: current.texts.map((item) => item.id === id ? { ...item, ...patch } : item),
    }));
  };
  const removeStageText = (id: string) => {
    stageText.update((current) => ({ ...current, texts: current.texts.filter((item) => item.id !== id) }));
  };

  return (
    <Shell>
      <PageTitle kicker="Settings" title={<>Tune the vibe.</>}>Saved to this browser's EmojiLive workspace, not your TikTok account. Clearing browser data resets them.</PageTitle>
      {q.error ? <ErrorCard message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !form ? <Skeleton className="h-96 rounded-[1.25rem]" /> : (
        <form className="sticker rise-in max-w-3xl px-5" onSubmit={(e) => { e.preventDefault(); save(form, "Settings saved").catch(() => undefined); }}>
          <Row label="Effect length" hint="How long each effect stays on screen.">
            <div className="flex items-center gap-3"><Slider min={2} max={8} step={1} value={[form.duration]} onValueChange={([v]) => set("duration", v)} data-testid="slider-duration" /><span className="w-10 font-mono font-bold">{form.duration}s</span></div>
          </Row>
          <Row label="Intensity" hint="How many particles each effect throws. Low is kinder to older phones.">
            <Seg id="intensity" value={form.intensity} onChange={(v) => set("intensity", v)} options={[{ v: "low", l: "Low" }, { v: "medium", l: "Medium" }, { v: "high", l: "High" }]} />
          </Row>
          <Row label="Effect cooldown" hint="Seconds between LIVE effects across all viewers. Keeps the stage readable.">
            <div className="flex items-center gap-3"><Slider min={1} max={15} step={1} value={[form.cooldown]} onValueChange={([v]) => set("cooldown", v)} data-testid="slider-cooldown" /><span className="w-10 font-mono font-bold">{form.cooldown}s</span></div>
          </Row>
          <Row label="Other emojis" hint="Animate standard emojis beyond the featured reactions. Joined emojis, flags and skin tones stay intact.">
            <Switch checked={form.otherEmojisEnabled} onCheckedChange={(v) => set("otherEmojisEnabled", v)} data-testid="switch-other-emojis" />
          </Row>
          <Row label="Show username" hint="Display @name alongside each effect.">
            <Switch checked={form.showUsername} onCheckedChange={(v) => set("showUsername", v)} data-testid="switch-username" />
          </Row>
          <Row label="Sound" hint="Soft chimes. Your browser still needs one tap on the stage to allow audio. Off by default.">
            <Switch checked={form.soundEnabled} onCheckedChange={(v) => set("soundEnabled", v)} data-testid="switch-sound" />
          </Row>
          <Row label="Stage background" hint="For screen sharing pick a visible background. Transparent only helps with an external compositor.">
            <div className="grid grid-cols-3 gap-2">
              {(["midnight", "aurora", "transparent"] as const).map((b) => (
                <button key={b} type="button" onClick={() => { set("background", b); if (media.record?.enabled) void disableCustomMedia(); }} data-testid={"bg-" + b}
                  className={cn("flex flex-col overflow-hidden rounded-xl border-2 text-xs font-bold capitalize transition-transform", form.background === b ? "scale-105 border-primary ring-4 ring-primary/25" : "border-foreground")}>
                  <span className={cn("h-12", b === "transparent" ? "stage-checker" : "stage-" + b)} /><span className="bg-card py-1">{b}</span>
                </button>
              ))}
            </div>
            {form.background === "transparent" && <p className="mt-2 flex gap-1.5 text-xs text-muted-foreground"><Info className="h-3.5 w-3.5 shrink-0" />On a phone screen-share, transparent shows as plain black.</p>}
          </Row>
          <Row label="Stage photo and video slideshow" hint="Add several files from your phone gallery. They stay in this browser on this device and are not uploaded to a server.">
            <div className="space-y-3">
              {media.url && media.currentItem && (
                <div className="overflow-hidden rounded-xl border-2 border-foreground/15 bg-black">
                  {media.currentItem.kind === "image"
                    ? <img src={media.url} alt="Selected Stage background" className="h-32 w-full object-cover" />
                    : <video src={media.url} playsInline muted autoPlay className="h-32 w-full object-cover" onEnded={media.next} />}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold">{media.currentItem.kind === "image" ? <ImageIcon className="h-4 w-4 shrink-0" /> : <Video className="h-4 w-4 shrink-0" />}{media.currentItem.name}</span>
                  </div>
                </div>
              )}
              {media.record && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-foreground/15 bg-background px-3 py-2 text-xs">
                  <span className="font-semibold">{media.record.enabled ? "Slideshow is active on Stage" : "Slideshow is paused"}</span>
                  <div className="flex gap-2">
                    {media.record.enabled
                      ? <button type="button" onClick={disableCustomMedia} className="rounded-full border-2 border-foreground/20 px-3 py-1 font-bold">Use built-in</button>
                      : <button type="button" onClick={() => void enableCustomMedia()} className="rounded-full border-2 border-primary bg-primary px-3 py-1 font-bold text-primary-foreground">Use on Stage</button>}
                    <button type="button" onClick={removeCustomMedia} aria-label="Clear slideshow" className="rounded-full border-2 border-foreground/20 p-1.5"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              )}
              {!!media.record?.items.length && (
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-foreground/15 p-2">
                  {media.record.items.map((item, index) => (
                    <li key={item.id} className="flex items-center gap-2 rounded-lg bg-background px-2 py-1.5 text-xs">
                      {item.kind === "image" ? <ImageIcon className="h-4 w-4 shrink-0" /> : <Video className="h-4 w-4 shrink-0" />}
                      <span className="min-w-0 flex-1 truncate"><span className="mr-1 font-mono text-muted-foreground">{index + 1}.</span>{item.name}</span>
                      <button type="button" onClick={() => void removeMediaItem(item.id)} aria-label={`Remove ${item.name}`} className="rounded-full p-1 hover:bg-muted"><Trash2 className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="press flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-foreground/35 bg-background px-3 py-3 text-sm font-bold hover:bg-muted">
                <ImagePlus className="h-5 w-5" />Add photos or videos
                <input type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" className="sr-only" data-testid="input-stage-background" onChange={(event) => { void onMediaChange(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
              </label>
              <p className="text-xs text-muted-foreground">Up to 12 files and 200 MB total. Photos slide every 8 seconds; videos play until they end. On Stage, tap Video sound to unmute. Each file limit: 12 MB per image, 40 MB per video.</p>
              {media.error && <p className="text-xs text-destructive">{media.error}</p>}
            </div>
          </Row>
          <Row label="Stage music playlist" hint="Add audio files from your phone. They are saved in this browser on this device, not uploaded to a server.">
            <div className="space-y-3">
              {music.tracks.length > 0 && (
                <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-foreground/15 p-2" data-testid="stage-music-playlist">
                  {music.tracks.map((track, index) => (
                    <li key={track.id} className="flex items-center gap-2 rounded-lg bg-background px-2 py-1.5 text-xs">
                      <Music2 className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1 truncate"><span className="mr-1 font-mono text-muted-foreground">{index + 1}.</span>{track.name}</span>
                      <button type="button" onClick={() => void removeMusicTrack(track.id)} aria-label={`Remove ${track.name}`} className="rounded-full p-1 hover:bg-muted">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="press flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-foreground/35 bg-background px-3 py-3 text-sm font-bold hover:bg-muted">
                <Music2 className="h-5 w-5" />Add music from phone
                <input type="file" multiple accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.webm" className="sr-only" data-testid="input-stage-music"
                  onChange={(event) => { void onMusicChange(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
              </label>
              <p className="text-xs text-muted-foreground">Up to 20 tracks, 20 MB each and 100 MB total. Open Stage and tap Play to start; phone browsers require a tap before audio can play.</p>
              {music.error && <p className="text-xs text-destructive">{music.error}</p>}
            </div>
          </Row>
          <Row label="Animated text on Stage" hint="Add up to five messages. They take turns appearing and repeat automatically while Stage is open.">
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  value={newText}
                  onChange={(event) => setNewText(event.currentTarget.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addStageText(); } }}
                  maxLength={80}
                  placeholder="Type a message for Stage"
                  aria-label="New animated Stage text"
                  data-testid="input-stage-text"
                  className="h-10 min-w-0 flex-1 rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm"
                />
                <button type="button" onClick={addStageText} disabled={!newText.trim() || stageText.settings.texts.length >= 5} data-testid="button-add-stage-text"
                  className="flex shrink-0 items-center gap-1 rounded-xl border-2 border-foreground bg-primary px-3 text-xs font-bold text-primary-foreground disabled:opacity-40"><Plus className="h-4 w-4" />Add</button>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-foreground/15 bg-background p-3">
                <label className="text-xs font-semibold">
                  Repeat every {stageText.settings.intervalSeconds}s
                  <input type="range" min="5" max="60" value={stageText.settings.intervalSeconds}
                    onChange={(event) => { const intervalSeconds = Number(event.currentTarget.value); stageText.update((current) => ({ ...current, intervalSeconds })); }}
                    aria-label="Text repeat interval" data-testid="slider-stage-text-interval" className="mt-2 w-full accent-primary" />
                </label>
                <label className="text-xs font-semibold">
                  Stay on screen {stageText.settings.displaySeconds}s
                  <input type="range" min="2" max="20" value={stageText.settings.displaySeconds}
                    onChange={(event) => { const displaySeconds = Number(event.currentTarget.value); stageText.update((current) => ({ ...current, displaySeconds })); }}
                    aria-label="Text display duration" data-testid="slider-stage-text-duration" className="mt-2 w-full accent-primary" />
                </label>
              </div>
              {stageText.settings.texts.length === 0
                ? <p className="rounded-xl border border-dashed border-foreground/20 p-3 text-xs text-muted-foreground">Add text to show it on Stage. It will begin displaying when you open Stage.</p>
                : <div className="max-h-[28rem] space-y-3 overflow-y-auto">
                    {stageText.settings.texts.map((item, index) => (
                      <div key={item.id} className="space-y-3 rounded-xl border-2 border-foreground/15 bg-background p-3" data-testid={"stage-text-card-" + item.id}>
                        <div className="flex gap-2">
                          <input value={item.text} maxLength={80} aria-label={`Stage message ${index + 1}`}
                            onChange={(event) => updateStageText(item.id, { text: event.currentTarget.value })}
                            className="h-9 min-w-0 flex-1 rounded-lg border border-foreground/20 bg-card px-2 text-sm font-semibold" />
                          <select value={item.animation} aria-label={`Animation for message ${index + 1}`}
                            onChange={(event) => updateStageText(item.id, { animation: event.currentTarget.value as StageTextAnimation })}
                            className="h-9 max-w-28 rounded-lg border border-foreground/20 bg-card px-2 text-xs font-bold">
                            <option value="pop">Pop</option>
                            <option value="bounce">Bounce</option>
                            <option value="slide">Slide</option>
                            <option value="pulse">Pulse</option>
                            <option value="type">Type</option>
                          </select>
                          <button type="button" onClick={() => removeStageText(item.id)} aria-label={`Remove message ${index + 1}`} data-testid={"button-remove-stage-text-" + index}
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-foreground/20 text-muted-foreground hover:bg-muted"><Trash2 className="h-4 w-4" /></button>
                        </div>
                        <label className="flex items-center gap-2 text-[11px] font-semibold">
                          Left/right <input type="range" min="5" max="95" value={item.x} onChange={(event) => updateStageText(item.id, { x: Number(event.currentTarget.value) })} className="min-w-0 flex-1 accent-primary" />
                          <span className="w-9 text-right font-mono">{item.x}%</span>
                        </label>
                        <label className="flex items-center gap-2 text-[11px] font-semibold">
                          Up/down <input type="range" min="8" max="92" value={item.y} onChange={(event) => updateStageText(item.id, { y: Number(event.currentTarget.value) })} className="min-w-0 flex-1 accent-primary" />
                          <span className="w-9 text-right font-mono">{item.y}%</span>
                        </label>
                      </div>
                    ))}
                  </div>}
              <p className="text-xs text-muted-foreground">Saved in this browser. Positions are adjusted with the left/right and up/down sliders. Text uses the selected animation and stays visible for the chosen time.</p>
            </div>
          </Row>
          <div className="sticky bottom-24 flex justify-end py-4 md:bottom-4">
            <button type="submit" disabled={!dirty || isPending} data-testid="button-save-settings" className="press inline-flex items-center gap-2 rounded-full border-2 border-foreground bg-primary px-6 py-2.5 font-bold text-primary-foreground shadow-[3px_3px_0_hsl(var(--ink))] disabled:opacity-50">
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{dirty ? "Save changes" : "All saved"}
            </button>
          </div>
        </form>
      )}
    </Shell>
  );
}
