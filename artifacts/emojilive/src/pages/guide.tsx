import { Link } from "wouter";
import { Check, X, ShieldAlert } from "lucide-react";
import { Shell, PageTitle } from "@/components/shell";

const steps = [
  ["Enter your username", "Type your TikTok handle in the Studio. We never ask for a password or stream key."],
  ["Pick and test effects", "Switch on up to 8. Hit Test to see them play. Tests are clearly marked and never sent to TikTok."],
  ["Go LIVE yourself", "Open TikTok and start a LIVE using its screen-share option (Mobile gaming / screen share, where your account has it)."],
  ["Come back to the stage", "Switch back to your browser and open Stage. Tap Connect in Studio first if you haven't. Your viewers now see the stage."],
  ["Viewers comment emojis", "When someone comments an emoji you enabled, the matching effect plays. Tap the stage any time to show or hide controls."],
];
const can = ["Show LIVE comments and usernames on the Stage", "Turn matching emoji comments into on-screen effects", "Run tests without TikTok at all", "Use your camera or a saved photo/video background on Stage"];
const cant = ["Start TikTok LIVE for you", "Draw on top of the native camera LIVE", "Create real gifts, coins or payouts", "Guarantee every account can screen-share; eligibility varies by TikTok"];

export default function GuidePage() {
  return (
    <Shell>
      <PageTitle kicker="Guide" title={<>Going live from<br />just your phone.</>}>Five steps, no PC, no stream key.</PageTitle>
      <ol className="grid gap-3 md:grid-cols-2">
        {steps.map(([t, d], i) => (
          <li key={t} className="sticker rise-in flex gap-4 p-5" style={{ animationDelay: i * 0.05 + "s" }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-foreground bg-accent font-mono text-lg font-bold">{i + 1}</span>
            <div><h3 className="text-lg font-extrabold">{t}</h3><p className="text-sm text-muted-foreground">{d}</p></div>
          </li>
        ))}
      </ol>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="sticker p-5"><h3 className="mb-3 text-lg font-extrabold">EmojiLive can</h3>
          <ul className="space-y-2">{can.map((c) => <li key={c} className="flex gap-2 text-sm"><Check className="h-4 w-4 shrink-0 text-secondary" />{c}</li>)}</ul></div>
        <div className="sticker bg-primary/5 p-5"><h3 className="mb-3 text-lg font-extrabold">EmojiLive can't</h3>
          <ul className="space-y-2">{cant.map((c) => <li key={c} className="flex gap-2 text-sm"><X className="h-4 w-4 shrink-0 text-primary" />{c}</li>)}</ul></div>
      </div>
      <div className="mt-6 flex gap-3 rounded-2xl border-2 border-dashed border-foreground/30 p-5 text-sm">
        <ShieldAlert className="h-5 w-5 shrink-0 text-primary" />
        <p>EmojiLive is independent and unofficial. It is not made by or affiliated with TikTok, and reads public LIVE comments through an unofficial connector that can break or be unavailable. Effects come from comments, not paid gifts. Transparent background only makes sense with an external compositor; for phone screen-share use Midnight or Aurora.</p>
      </div>
      <Link href="/" data-testid="link-guide-start" className="press mt-6 inline-flex rounded-full border-2 border-foreground bg-primary px-6 py-3 font-bold text-primary-foreground shadow-[3px_3px_0_hsl(var(--ink))]">Back to Studio</Link>
    </Shell>
  );
}
