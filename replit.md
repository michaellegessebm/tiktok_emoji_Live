# EmojiLive

A phone-first TikTok LIVE companion that turns emoji comments into animated effects on a screen-shared webpage.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API command; use its managed workflow to supply the port.
- Managed workflows: `artifacts/api-server: API Server` and `artifacts/emojilive: web`.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/db run generate` / `migrate` — create/apply Drizzle migrations for external hosting
- Required env: `DATABASE_URL` — Postgres connection string
- Render setup: see `RENDER.md` and the root `render.yaml`.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/emojilive` — studio, effects library, settings, guide, full-screen stage.
- `artifacts/api-server/src/routes/studio.ts` — anonymous browser workspace and effects API.
- `artifacts/api-server/src/lib/live.ts` — unofficial TikTok connection lifecycle and bounded event buffer.
- `lib/api-spec/openapi.yaml` — API contracts; regenerate client/schema code after edits.
- `lib/db/src/schema/studios.ts` — saved browser workspace settings.

## Architecture decisions

- Direct browser use keeps an opaque HTTP-only anonymous workspace cookie. Telegram Mini App launches verify signed Telegram `initData` and map each Telegram user to a private studio; never trust `initDataUnsafe` or log launch data.
- Live event buffers and counters are session-only; settings survive server restarts. Publishing needs a server instance that supports the persistent TikTok listener. Multiple independent server instances would require shared event transport before scaling horizontally.
- TikTok connectivity is unofficial and can fail or require a future provider change. Never fake a successful live connection.

## Product

Creators choose emoji-triggered effects, test them without being LIVE, configure animation preferences, and screen-share the full-screen stage from Android. Optional browser camera and sound require explicit user action. Test and live events are labeled separately.

## User preferences

Keep the setup easy for phone-only users. The user uses Android, has no stream key, and confirmed screen sharing is available. No PC or stream-key dependency in this flow.
The user asked to "add all emoji with a good animation," rather than limit comment reactions to a small preset list.
- Keep automatic reactions for standard keyboard emojis and supported TikTok emoji codes; provide a larger selectable catalog and distinctive motions for clapping and kisses.

## Gotchas

- A browser cannot draw over TikTok's native camera LIVE or start TikTok screen sharing.
- Effects are visual comment reactions, not paid TikTok gifts or currency.
- The app must be opened and remain visible after TikTok screen sharing starts. Camera/microphone compatibility depends on the phone.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
