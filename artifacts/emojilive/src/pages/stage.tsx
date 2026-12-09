import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useGetStudio, useListEffects, type LiveEvent } from "@workspace/api-client-react";
import { ArrowLeft, Camera, CameraOff, Maximize, Volume2, VolumeX, FlaskConical, WifiOff, Hand, Eye, EyeOff, Music2, Play, Pause, SkipBack, SkipForward } from "lucide-react";
import { EffectLayer } from "@/components/effect-layer";
import { useEffectPlayer } from "@/hooks/use-effect-player";
import { useLiveFeed } from "@/hooks/use-live-feed";
import { useFireTest } from "@/hooks/use-studio-actions";
import { useStageMedia } from "@/hooks/use-stage-media";
import { useStageAudio } from "@/hooks/use-stage-audio";
import { StageDrawingCanvas } from "@/components/stage-drawing-canvas";
import { MusicVisualizer } from "@/components/music-visualizer";
import { useStageOverlaySettings } from "@/lib/stage-overlays";
import { connectMusicAnalyser, loadMusicVisualizerColors, loadMusicVisualizerStyle, musicVisualizerStyles, saveMusicVisualizerColors, saveMusicVisualizerStyle, setMusicAudioVolume, type MusicVisualizerColors, type MusicVisualizerStyle } from "@/lib/music-visualizer";
import { unlockAudio } from "@/lib/live";
import { cn } from "@/lib/utils";

export default function StagePage() {
  const studioQ = useGetStudio();
  const effectsQ = useListEffects();
  const studio = studioQ.data;
  const [sound, setSound] = useState(false);
  const player = useEffectPlayer(effectsQ.data, studio, sound && !!studio?.soundEnabled);
  const feed = useLiveFeed(player.enqueue, !!studio);
  const test = useFireTest(feed.ingest);
  const stageMedia = useStageMedia();
  const stageAudio = useStageAudio();
  const { settings: overlaySettings } = useStageOverlaySettings();
  const [controls, setControls] = useState(true);
  const [cam, setCam] = useState<"off" | "asking" | "on" | "denied">("off");
  const [camErr, setCamErr] = useState("");
  const [camQuality, setCamQuality] = useState("");
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoVolume, setVideoVolume] = useState(0.65);
  const [videoAudioError, setVideoAudioError] = useState("");
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.65);
  const [musicError, setMusicError] = useState("");
  const [visualizerError, setVisualizerError] = useState("");
  const [musicAnalyser, setMusicAnalyser] = useState<AnalyserNode | null>(null);
  const [visualizerStyle, setVisualizerStyle] = useState<MusicVisualizerStyle>(loadMusicVisualizerStyle);
  const [visualizerColors, setVisualizerColors] = useState<MusicVisualizerColors>(loadMusicVisualizerColors);
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [eraseMode, setEraseMode] = useState(false);
  const [brushColor, setBrushColor] = useState("#ff4f88");
  const [brushWidth, setBrushWidth] = useState(7);
  const [clearDrawingKey, setClearDrawingKey] = useState(0);
  const [activeTextId, setActiveTextId] = useState<string | null>(null);
  const [activeGift, setActiveGift] = useState<LiveEvent | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const backgroundVideo = useRef<HTMLVideoElement>(null);
  const musicAudio = useRef<HTMLAudioElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const commentsList = useRef<HTMLDivElement>(null);

  const stopCam = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setCam("off"); setCamQuality(""); };
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => {
    if (!drawEnabled || !controls) return;
    const timer = window.setTimeout(() => setControls(false), 5000);
    return () => window.clearTimeout(timer);
  }, [drawEnabled, controls]);
  useEffect(() => {
    const texts = overlaySettings.texts;
    if (texts.length === 0) {
      setActiveTextId(null);
      return;
    }
    let index = 0;
    let nextTimer = 0;
    let hideTimer = 0;
    const displayNext = () => {
      const item = texts[index];
      setActiveTextId(item.id);
      index = (index + 1) % texts.length;
      hideTimer = window.setTimeout(() => setActiveTextId(null), overlaySettings.displaySeconds * 1000);
      nextTimer = window.setTimeout(displayNext, Math.max(overlaySettings.intervalSeconds, overlaySettings.displaySeconds) * 1000);
    };
    displayNext();
    return () => {
      window.clearTimeout(nextTimer);
      window.clearTimeout(hideTimer);
    };
  }, [overlaySettings]);
  useEffect(() => {
    const element = backgroundVideo.current;
    if (!element) return;
    element.volume = videoVolume;
    element.muted = videoMuted;
    void element.play().catch(() => {
      if (!videoMuted) {
        element.muted = true;
        setVideoMuted(true);
        setVideoAudioError("Tap Video sound again to allow playback audio.");
      }
    });
  }, [stageMedia.url, stageMedia.currentItem?.id, videoMuted, videoVolume]);
  useEffect(() => {
    const element = musicAudio.current;
    if (!element || !musicPlaying || !stageAudio.url) return;
    setMusicAudioVolume(element, musicVolume);
    void element.play().catch(() => {
      setMusicPlaying(false);
      setMusicError("Tap Play to allow music playback in this browser.");
    });
  }, [stageAudio.url]);

  const toggleVideoSound = () => {
    const element = backgroundVideo.current;
    if (!element) return;
    if (!videoMuted) {
      element.muted = true;
      setVideoMuted(true);
      setVideoAudioError("");
      return;
    }
    element.volume = videoVolume;
    element.muted = false;
    void element.play().then(() => {
      setVideoMuted(false);
      setVideoAudioError("");
    }).catch(() => {
      element.muted = true;
      setVideoAudioError("Your browser blocked audio. Tap Video sound again.");
    });
  };

  const changeVideoVolume = (value: number) => {
    const volume = value / 100;
    setVideoVolume(volume);
    const element = backgroundVideo.current;
    if (element) {
      element.volume = volume;
      if (volume === 0) {
        element.muted = true;
        setVideoMuted(true);
      } else if (!videoMuted) {
        element.muted = false;
      }
    }
  };
  const toggleMusic = () => {
    const element = musicAudio.current;
    if (!element) return;
    if (musicPlaying) {
      element.pause();
      setMusicPlaying(false);
      return;
    }
    const graph = connectMusicAnalyser(element, musicVolume);
    if (graph) {
      setMusicAnalyser(graph.analyser);
      void graph.context.resume().catch(() => setVisualizerError("The browser could not start the music visualizer."));
      setVisualizerError("");
    } else {
      setMusicAnalyser(null);
      setVisualizerError("The music visualizer isn't supported in this browser. Music can still play.");
    }
    setMusicAudioVolume(element, musicVolume);
    void element.play().then(() => {
      setMusicPlaying(true);
      setMusicError("");
    }).catch(() => {
      setMusicPlaying(false);
      setMusicError("This audio file could not play in your browser. Try an MP3 or M4A file.");
    });
  };
  const changeMusicVolume = (value: number) => {
    const volume = value / 100;
    setMusicVolume(volume);
    if (musicAudio.current) setMusicAudioVolume(musicAudio.current, volume);
  };
  const changeVisualizerStyle = (style: MusicVisualizerStyle) => {
    setVisualizerStyle(style);
    saveMusicVisualizerStyle(style);
  };
  const changeVisualizerColor = (key: keyof MusicVisualizerColors, value: string) => {
    setVisualizerColors((current) => {
      const colors = { ...current, [key]: value };
      saveMusicVisualizerColors(colors);
      return colors;
    });
  };

  const startCam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setCam("denied"); setCamErr("This browser can't share the camera here."); return; }
    setCam("asking");
    try {
      let s: MediaStream;
      try {
        s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "user" },
            width: { ideal: 1920, min: 1280 },
            height: { ideal: 1080, min: 720 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        });
      } catch (error) {
        const errorName = (error as Error).name;
        if (errorName !== "OverconstrainedError" && errorName !== "ConstraintNotSatisfiedError") throw error;
        s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "user" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        });
      }
      const { width, height } = s.getVideoTracks()[0]?.getSettings() ?? {};
      setCamQuality(width && height ? `${Math.min(width, height)}p` : "HD");
      stream.current = s; setCam("on");
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; void video.current.play(); } });
    } catch (e) {
      setCam("denied");
      setCamQuality("");
      setCamErr((e as Error).name === "NotAllowedError" ? "Camera permission was declined. The stage works fine without it." : "Couldn't start the camera. Using the background instead.");
    }
  };

  const conn = feed.connection ?? studio?.connection;
  const bg = studio?.background ?? "midnight";
  const enabled = (effectsQ.data ?? []).filter((e) => studio?.enabledEffectIds.includes(e.id));
  const comments = feed.events.filter((event) => event.source === "live" || event.source === "demo").reverse().slice(-10);
  const latestGift = feed.events.find((event) => (event.source === "live" || event.source === "demo") && event.emoji);
  const activeText = overlaySettings.texts.find((item) => item.id === activeTextId);
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  useEffect(() => {
    if (!latestGift || Date.now() - Date.parse(latestGift.createdAt) > 10_000) return;
    setActiveGift(latestGift);
    const timer = window.setTimeout(() => setActiveGift(null), 5000);
    return () => window.clearTimeout(timer);
  }, [latestGift?.id]);

  useEffect(() => {
    const list = commentsList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [comments.length, comments[comments.length - 1]?.id]);

  return (
    <div className={cn("relative h-[100dvh] w-full select-none overflow-hidden text-white", cam === "on" ? "bg-[#120a1c]" : "stage-" + bg)} onClick={() => setControls((c) => !c)} data-testid="stage-root">
      {stageMedia.url && cam !== "on" && stageMedia.currentItem?.kind === "image" && <img key={stageMedia.currentItem.id} src={stageMedia.url} alt="" className="absolute inset-0 h-full w-full object-cover" data-testid="image-stage-background" />}
      {stageMedia.url && cam !== "on" && stageMedia.currentItem?.kind === "video" && <video key={stageMedia.currentItem.id} ref={backgroundVideo} src={stageMedia.url} playsInline muted={videoMuted} autoPlay className="absolute inset-0 h-full w-full object-cover" onEnded={stageMedia.next} data-testid="video-stage-background" />}
      {cam === "on" && <video ref={video} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" data-testid="video-camera" />}
      {musicPlaying && musicAnalyser && (
        <div className="pointer-events-none absolute inset-x-[9%] bottom-[19%] z-0 h-[23dvh] max-h-56" data-testid="stage-music-visualizer">
          <MusicVisualizer analyser={musicAnalyser} style={visualizerStyle} colors={visualizerColors} />
        </div>
      )}
      <StageDrawingCanvas enabled={drawEnabled} erase={eraseMode} color={brushColor} width={brushWidth} clearKey={clearDrawingKey} />
      <EffectLayer bursts={player.bursts} showUsername={studio?.showUsername ?? true} />
      {activeGift && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-30 w-[min(92%,24rem)] -translate-x-1/2 live-comment-enter" role="status" aria-live="polite" data-testid="stage-gift-notification">
          <div className="flex items-center gap-3 rounded-2xl border border-white/25 bg-black/70 px-4 py-3 shadow-2xl backdrop-blur-md">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15 text-3xl" aria-hidden="true">{activeGift.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-pink-200">
                {activeGift.source === "demo" ? "Demo gift" : "LIVE emoji"}
              </p>
              <p className="truncate text-sm font-extrabold text-white">@{activeGift.username}</p>
              <p className="truncate text-xs font-semibold text-white/75">
                {activeGift.source === "demo" ? "sent" : "commented"} {(effectsQ.data ?? []).find((effect) => effect.id === activeGift.effectId)?.name ?? "an emoji"}
              </p>
            </div>
          </div>
        </div>
      )}
      {activeText && (
        <div
          key={`${activeText.id}-${activeText.animation}`}
          className={`stage-text-overlay stage-text-${activeText.animation}`}
          style={{
            left: `${activeText.x}%`,
            top: `${activeText.y}%`,
            translate: activeText.x < 50 ? "0 -50%" : activeText.x > 50 ? "-100% -50%" : "-50% -50%",
            maxWidth: activeText.x === 50 ? "min(88vw, 30rem)" : `min(30rem, ${activeText.x < 50 ? `calc(100% - ${activeText.x}%)` : `${activeText.x}%`})`,
            textAlign: activeText.x < 50 ? "left" : activeText.x > 50 ? "right" : "center",
            "--stage-text-duration": `${overlaySettings.displaySeconds}s`,
          } as React.CSSProperties}
          aria-live="polite"
          data-testid="stage-animated-text"
        >
          {activeText.text}
        </div>
      )}

      {comments.length > 0 && (
        <aside className="pointer-events-none absolute left-3 top-14 z-20 w-[min(82%,27rem)] sm:left-6" onClick={stop} aria-label="Recent LIVE comments" data-testid="stage-comment-overlay">
          <div ref={commentsList} className="flex max-h-[65dvh] flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
            {comments.map((event) => (
              <div key={event.id} className="stage-chat-comment flex min-w-0 items-baseline gap-2 py-0.5" data-testid={"stage-comment-" + event.id}>
                <span className="shrink-0 font-serif text-[13px] font-extrabold italic tracking-wide text-amber-300">
                  @{event.username}
                </span>
                <p className="min-w-0 break-words text-[14px] font-semibold leading-snug text-white">{event.comment}</p>
              </div>
            ))}
          </div>
        </aside>
      )}

      {(conn?.status === "error" || feed.error) && (
        <div className="absolute left-3 top-3 z-30 flex max-w-[80%] items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-xs backdrop-blur" data-testid="stage-offline">
          <WifiOff className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{feed.error ? "Offline. Retrying..." : conn?.message}</span>
        </div>
      )}

      {!controls && (
        <button type="button" onClick={(event) => { event.stopPropagation(); setControls(true); }} data-testid="button-show-stage-controls"
          aria-label="Show stage controls" title="Show stage controls" className="absolute right-3 top-3 z-40 grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/60 text-xs font-semibold text-white shadow-lg backdrop-blur">
          <Eye className="h-4 w-4" />
        </button>
      )}

      <div className={cn("absolute inset-x-0 bottom-0 z-30 p-4 transition-all duration-300", controls ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0")} onClick={stop}>
        <div className="mx-auto max-w-xl rounded-3xl border border-white/15 bg-black/55 p-4 backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono uppercase tracking-wider text-white/70" data-testid="stage-status">{conn?.status === "connected" ? "Listening to @" + studio?.username : conn?.status === "connecting" ? "Connecting..." : "Not connected / tests only"}</span>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 text-white/60"><Hand className="h-3.5 w-3.5" />{drawEnabled ? "Controls auto-hide in 5s" : "Tap stage to hide"}</span>
              <button type="button" onClick={() => setControls(false)} data-testid="button-hide-stage-controls" aria-label="Hide stage controls" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
                <EyeOff className="h-4 w-4" />
              </button>
            </div>
          </div>
          {enabled.length > 0 && (
            <div className="mb-3 flex gap-2 overflow-x-auto">
              {enabled.map((e) => (
                <button key={e.id} onClick={() => test.fire(e.id)} disabled={test.testingId === e.id} data-testid={"stage-test-" + e.id}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold active:scale-95"><span className="text-lg">{e.emoji}</span><FlaskConical className="h-3 w-3 opacity-60" /></button>
              ))}
            </div>
          )}
          <div className="mb-3 rounded-2xl bg-white/10 p-2.5" onClick={stop}>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => { setDrawEnabled(true); setEraseMode(false); }} aria-pressed={drawEnabled && !eraseMode} data-testid="button-stage-brush"
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${drawEnabled && !eraseMode ? "bg-fuchsia-300 text-black" : "bg-white/10"}`}>Brush</button>
              <button type="button" onClick={() => { setDrawEnabled(true); setEraseMode(true); }} aria-pressed={drawEnabled && eraseMode} data-testid="button-stage-eraser"
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${drawEnabled && eraseMode ? "bg-fuchsia-300 text-black" : "bg-white/10"}`}>Eraser</button>
              <button type="button" onClick={() => setDrawEnabled(false)} data-testid="button-stage-done-drawing" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold">Done</button>
              <button type="button" onClick={() => setClearDrawingKey((value) => value + 1)} data-testid="button-stage-clear-drawing" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold">Clear</button>
              {!eraseMode && <input type="color" aria-label="Brush color" value={brushColor} onChange={(event) => setBrushColor(event.currentTarget.value)} data-testid="input-stage-brush-color" className="h-8 w-9 cursor-pointer rounded-md border-0 bg-transparent p-0" />}
            </div>
            {drawEnabled && (
              <label className="mt-2 flex items-center gap-2 px-1 text-[11px] text-white/80">
                Brush size
                <input type="range" min="2" max="24" value={brushWidth} onChange={(event) => setBrushWidth(Number(event.currentTarget.value))} aria-label="Brush size" data-testid="slider-stage-brush-size" className="min-w-0 flex-1 accent-fuchsia-300" />
                <span className="w-6 text-right font-mono">{brushWidth}</span>
              </label>
            )}
          </div>
          {stageMedia.currentItem?.kind === "video" && (
            <div className="mb-3 flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2" onClick={stop}>
              <button type="button" onClick={toggleVideoSound} data-testid="button-video-audio-toggle" className="flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                {videoMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {videoMuted ? "Video sound off" : "Video sound on"}
              </button>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={Math.round(videoVolume * 100)}
                aria-label="Video background volume"
                data-testid="slider-video-volume"
                onChange={(event) => changeVideoVolume(Number(event.currentTarget.value))}
                className="h-2 min-w-0 flex-1 accent-fuchsia-300"
              />
              <span className="w-9 text-right font-mono text-[10px] text-white/75">{Math.round(videoVolume * 100)}%</span>
            </div>
          )}
          {videoAudioError && stageMedia.currentItem?.kind === "video" && <p className="mb-2 text-center text-xs text-amber-100">{videoAudioError}</p>}
          <audio
            ref={musicAudio}
            src={stageAudio.url || undefined}
            preload="metadata"
            loop={stageAudio.tracks.length === 1}
            onEnded={() => { if (stageAudio.tracks.length > 1) stageAudio.next(); }}
            className="hidden"
            data-testid="stage-music-player"
          />
          <div className="mb-3 rounded-2xl bg-white/10 p-2.5" onClick={stop}>
            {stageAudio.currentTrack ? (
              <>
                <div className="flex items-center gap-2">
                  <Music2 className="h-4 w-4 shrink-0 text-pink-200" />
                  <select
                    value={stageAudio.currentTrack.id}
                    onChange={(event) => { stageAudio.select(event.currentTarget.value); setMusicError(""); }}
                    aria-label="Choose Stage music"
                    data-testid="select-stage-music"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 text-xs font-semibold text-white"
                  >
                    {stageAudio.tracks.map((track) => <option key={track.id} value={track.id} className="bg-slate-900">{track.name}</option>)}
                  </select>
                  <button type="button" onClick={() => stageAudio.next(-1)} aria-label="Previous music track" data-testid="button-stage-music-previous" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10">
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={toggleMusic} aria-label={musicPlaying ? "Pause music" : "Play music"} data-testid="button-stage-music-toggle" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-fuchsia-300 text-black">
                    {musicPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button type="button" onClick={() => stageAudio.next()} aria-label="Next music track" data-testid="button-stage-music-next" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10">
                    <SkipForward className="h-4 w-4" />
                  </button>
                </div>
                <label className="mt-2 flex items-center gap-2 px-1 text-[11px] text-white/80">
                  <Volume2 className="h-4 w-4 shrink-0" />
                  <input type="range" min="0" max="100" step="5" value={Math.round(musicVolume * 100)}
                    onChange={(event) => changeMusicVolume(Number(event.currentTarget.value))}
                    aria-label="Stage music volume" data-testid="slider-stage-music-volume" className="min-w-0 flex-1 accent-fuchsia-300" />
                  <span className="w-9 text-right font-mono">{Math.round(musicVolume * 100)}%</span>
                </label>
                <label className="mt-2 flex items-center gap-2 px-1 text-[11px] text-white/80">
                  Visualizer style
                  <select value={visualizerStyle} onChange={(event) => changeVisualizerStyle(event.currentTarget.value as MusicVisualizerStyle)}
                    aria-label="Music visualizer style" data-testid="select-music-visualizer-style"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 text-xs font-semibold text-white">
                    {musicVisualizerStyles.map((style) => <option key={style.id} value={style.id} className="bg-slate-900">{style.label}</option>)}
                  </select>
                </label>
                <div className="mt-2 flex items-center gap-4 px-1 text-[11px] text-white/80">
                  <label className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    Main color
                    <input type="color" value={visualizerColors.primary} onChange={(event) => changeVisualizerColor("primary", event.currentTarget.value)}
                      aria-label="Music visualizer main color" data-testid="input-visualizer-main-color" className="h-7 w-9 cursor-pointer rounded-md border-0 bg-transparent p-0" />
                  </label>
                  <label className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    Accent color
                    <input type="color" value={visualizerColors.accent} onChange={(event) => changeVisualizerColor("accent", event.currentTarget.value)}
                      aria-label="Music visualizer accent color" data-testid="input-visualizer-accent-color" className="h-7 w-9 cursor-pointer rounded-md border-0 bg-transparent p-0" />
                  </label>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center gap-2 py-1 text-xs text-white/75">
                <Music2 className="h-4 w-4" />No music added.
                <Link href="/settings" className="font-bold text-pink-200 underline underline-offset-2">Add tracks in Settings</Link>
              </div>
            )}
          </div>
          {musicError && <p className="mb-2 text-center text-xs text-amber-100" role="status">{musicError}</p>}
          {visualizerError && musicPlaying && <p className="mb-2 text-center text-xs text-amber-100" role="status">{visualizerError}</p>}
          <div className="grid grid-cols-4 gap-2">
            <Link href="/" data-testid="link-stage-back" className="flex flex-col items-center gap-1 rounded-2xl bg-white/10 py-2 text-[11px] font-semibold"><ArrowLeft className="h-5 w-5" />Studio</Link>
            <button onClick={() => (cam === "on" ? stopCam() : startCam())} disabled={cam === "asking"} data-testid="button-camera" className="flex flex-col items-center gap-1 rounded-2xl bg-white/10 py-2 text-[11px] font-semibold">
              {cam === "on" ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}{cam === "on" ? "Cam off" : cam === "asking" ? "Asking" : "Camera"}
              {cam === "on" && camQuality && <span className="text-[9px] text-white/60">{camQuality}</span>}
            </button>
            <button onClick={() => { if (!sound) unlockAudio(); setSound(!sound); }} disabled={!studio?.soundEnabled} data-testid="button-stage-sound" className="flex flex-col items-center gap-1 rounded-2xl bg-white/10 py-2 text-[11px] font-semibold disabled:opacity-40">
              {sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}{studio?.soundEnabled ? (sound ? "Sound on" : "Muted") : "Sound off"}
            </button>
            <button onClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)} data-testid="button-fullscreen" className="flex flex-col items-center gap-1 rounded-2xl bg-white/10 py-2 text-[11px] font-semibold"><Maximize className="h-5 w-5" />Full</button>
          </div>
          {cam === "denied" && <p className="mt-2 text-center text-xs text-white/70" data-testid="text-camera-error">{camErr}</p>}
          {stageMedia.record?.enabled && <p className="mt-2 text-center text-xs text-white/70">{stageMedia.record.items.length > 1 ? `Slideshow ${stageMedia.currentItem ? `• ${stageMedia.record.items.findIndex((item) => item.id === stageMedia.currentItem?.id) + 1}/${stageMedia.record.items.length}` : ""}` : "Using your saved background"}{stageMedia.currentItem?.kind === "video" ? " • video advances when it ends" : ""}. Change it in Settings.</p>}
          {bg === "transparent" && cam !== "on" && !stageMedia.record?.enabled && <p className="mt-2 text-center text-xs text-white/70">Transparent shows black on screen-share. Pick Midnight or Aurora in Settings.</p>}
        </div>
      </div>
    </div>
  );
}
