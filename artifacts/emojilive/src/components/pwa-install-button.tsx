import { useEffect, useState } from "react";
import { Download, Share2, X } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type InstallHelp = "ios" | "android" | "other";

function isStandalone() {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || navigatorWithStandalone.standalone === true;
}

function getInstallHelp(): InstallHelp {
  const userAgent = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "other";
}

export function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpType, setHelpType] = useState<InstallHelp>("other");

  useEffect(() => {
    setInstalled(isStandalone());
    setHelpType(getInstallHelp());

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setHelpOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) {
      setHelpOpen((open) => !open);
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === "accepted") setInstalled(true);
    else setHelpOpen(true);
  };

  if (installed) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void install()}
        aria-expanded={helpOpen}
        aria-haspopup="dialog"
        data-testid="button-install-app"
        className="press inline-flex items-center gap-1.5 rounded-full border-2 border-foreground bg-card px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0_hsl(var(--ink))]"
      >
        <Download className="h-4 w-4" />
        <span>Install</span>
      </button>

      {helpOpen && (
        <section
          role="dialog"
          aria-label="Install EmojiLive"
          className="absolute right-0 top-full z-50 mt-3 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border-2 border-foreground bg-card p-4 text-card-foreground shadow-[4px_4px_0_hsl(var(--ink))]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-extrabold">Add EmojiLive to your phone</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {helpType === "ios"
                  ? "In Safari, tap Share, then Add to Home Screen, then Add."
                  : helpType === "android"
                    ? "In your browser menu, choose Install app or Add to Home screen."
                    : "Open this page in your phone's browser and choose Install app or Add to Home screen from its menu."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              aria-label="Close install instructions"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {helpType === "ios" && (
            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-primary">
              <Share2 className="h-4 w-4" />
              Safari's Share button is at the bottom of the screen.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
