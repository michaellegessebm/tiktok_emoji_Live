import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((error: unknown) => console.warn('EmojiLive offline support could not start:', error));
  });
}

type TelegramWebAppBridge = {
  initData: string;
  ready: () => void;
  expand: () => void;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebAppBridge };
  }
}

const root = createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
});

function renderApp() {
  root.render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}

function renderTelegramLaunchError() {
  root.render(
    <main className="grid min-h-[100dvh] place-items-center bg-[#120a1c] px-6 text-white">
      <section className="w-full max-w-sm rounded-3xl border border-white/15 bg-white/5 p-6 text-center shadow-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-pink-200">Telegram sign-in</p>
        <h1 className="mt-3 text-2xl font-extrabold">Open EmojiLive from the bot</h1>
        <p className="mt-3 text-sm leading-6 text-white/70">
          Telegram could not verify this launch. Return to the EmojiLive bot and open the Mini App from its menu button.
        </p>
        <button
          type="button"
          className="mt-5 rounded-xl bg-pink-500 px-5 py-3 font-bold text-white"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
      </section>
    </main>,
  );
}

async function bootstrap() {
  const webApp = window.Telegram?.WebApp;
  if (!webApp?.initData) {
    renderApp();
    return;
  }

  webApp.ready();
  webApp.expand();

  root.render(
    <main className="grid min-h-[100dvh] place-items-center bg-[#120a1c] px-6 text-white">
      <p className="text-sm font-semibold">Opening your EmojiLive studio…</p>
    </main>,
  );

  try {
    const response = await fetch('/api/telegram/auth', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ initData: webApp.initData }),
    });
    const result = await response.json().catch(() => null) as { authenticated?: boolean } | null;
    if (!response.ok || result?.authenticated !== true) {
      renderTelegramLaunchError();
      return;
    }
    renderApp();
  } catch {
    renderTelegramLaunchError();
  }
}

void bootstrap();
