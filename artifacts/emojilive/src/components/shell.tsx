import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Home, Sparkles, SlidersHorizontal, BookOpen, MonitorPlay, WalletCards } from "lucide-react";
import { cn } from "@/lib/utils";
import { PwaInstallButton } from "@/components/pwa-install-button";

const nav = [
  { href: "/", label: "Studio", icon: Home },
  { href: "/effects", label: "Effects", icon: Sparkles },
  { href: "/wallet", label: "Wallet", icon: WalletCards },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal },
  { href: "/guide", label: "Guide", icon: BookOpen },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" data-testid="link-home">
      <span className="grid h-9 w-9 -rotate-6 place-items-center rounded-xl border-2 border-foreground bg-primary text-primary-foreground shadow-[3px_3px_0_hsl(var(--ink))]">
        <Sparkles className="h-5 w-5" />
      </span>
      <span className="text-xl font-extrabold tracking-tight">Emoji<span className="text-primary">Live</span></span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  return (
    <div className="min-h-[100dvh] pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b-2 border-foreground bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} data-testid={"link-nav-" + n.label.toLowerCase()}
                className={cn("rounded-full px-4 py-1.5 text-sm font-semibold transition-colors", loc === n.href ? "bg-foreground text-background" : "hover:bg-muted")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <PwaInstallButton />
            <Link href="/stage" data-testid="link-stage" className="press inline-flex items-center gap-2 rounded-full border-2 border-foreground bg-primary px-4 py-1.5 text-sm font-bold text-primary-foreground shadow-[3px_3px_0_hsl(var(--ink))]">
              <MonitorPlay className="h-4 w-4" />Stage
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-6">{children}</main>
      <nav className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 rounded-2xl border-2 border-foreground bg-card p-1.5 shadow-[4px_4px_0_hsl(var(--ink))] md:hidden">
        {nav.map((n) => {
          const on = loc === n.href;
          return (
            <Link key={n.href} href={n.href} data-testid={"link-tab-" + n.label.toLowerCase()}
              className={cn("flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-colors", on ? "bg-foreground text-background" : "text-muted-foreground")}>
              <n.icon className={cn("h-5 w-5 transition-transform", on && "-translate-y-0.5")} />{n.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function PageTitle({ kicker, title, children }: { kicker: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="rise-in mb-6">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">{kicker}</p>
      <h1 className="mt-1 text-4xl font-extrabold leading-[0.95] tracking-tight md:text-5xl">{title}</h1>
      {children && <p className="mt-3 max-w-xl text-muted-foreground">{children}</p>}
    </div>
  );
}

export function ErrorCard({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="sticker flex flex-col items-start gap-3 bg-primary/10 p-5" data-testid="error-card">
      <p className="font-bold">That didn't load.</p>
      <p className="text-sm text-muted-foreground">{message}</p>
      {onRetry && <button onClick={onRetry} data-testid="button-retry" className="press rounded-full border-2 border-foreground bg-card px-4 py-1.5 text-sm font-bold">Try again</button>}
    </div>
  );
}
