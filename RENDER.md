# Deploy EmojiLive to Render

EmojiLive can run as one Render Node web service with its Vite app and `/api` on the same HTTPS origin, plus a Render PostgreSQL database. Keeping one origin preserves the app's HTTP-only workspace cookie.

## Deploy

1. Stop the Replit **API Server** workflow before deploying. It currently polls this Telegram bot; only one server can poll with the same token.
2. Push this repository to GitHub and connect it to Render.
3. In Render, create a Blueprint from the repository's root `render.yaml`.
4. Choose an always-on web service plan and a persistent PostgreSQL plan. Free web services sleep after 15 minutes without inbound HTTP or WebSocket traffic; Telegram's long polling is outbound traffic, so it does not keep a free service awake.
5. Enter the Telegram bot token when Render requests `TELEGRAM_BOT_TOKEN`. Do not put it in the repository or a chat message. Render generates `SESSION_SECRET` and supplies `DATABASE_URL` from its PostgreSQL service.
6. Let the first deploy finish. Copy the service's HTTPS URL, add it to the service's environment as `TELEGRAM_MINI_APP_URL`, and redeploy. On startup, the bot sets its Telegram chat menu button to that URL.
7. Open the bot in Telegram and send `/start`. Tap **Open EmojiLive** to reveal the chat's Mini App button, then tap **EmojiLive** to open your personal studio.

The Blueprint builds the frontend and API, serves the app and API from the same domain, and runs the committed Drizzle migrations before each deploy. `TELEGRAM_BOT_ENVIRONMENT=production` ensures the Render API process owns Telegram polling.

## Before switching over

- The Render database starts empty. Render does not copy rows from Replit's managed database. Export and import any studio or wallet data you need before switching; this Blueprint only creates the schema.
- Keep only one process polling Telegram with this bot token. Leave the Replit API workflow stopped while Render owns the bot.
- Keep the Render service at one instance. Live comment listeners and event buffers are currently held in that process.
- Real deposits and withdrawals remain disabled; hosting the app does not connect a payment or payout provider.

## Telegram identity

The Mini App sends Telegram's raw launch data to the API. The API verifies Telegram's HMAC and timestamp, then issues an HTTP-only session tied to that Telegram user's own studio. Direct browser visits still use anonymous device workspaces. The bot token and session secret are never sent to the frontend.
