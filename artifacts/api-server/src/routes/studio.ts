import { Router, type IRouter, type Request, type Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import rateLimit from "express-rate-limit";
import { db, studiosTable, type StudioRecord } from "@workspace/db";
import {
  ListEffectsResponse, GetStudioResponse, UpdateStudioBody, UpdateStudioResponse,
  ConnectLiveResponse, DisconnectLiveResponse, TestEffectBody, TestEffectResponse,
  GetLiveEventsQueryParams, GetLiveEventsResponse,
  GetDemoWalletResponse, CreateDemoAccountBody, CreateDemoAccountResponse,
  TopUpDemoCoinsBody, TopUpDemoCoinsResponse, RequestDemoPayoutBody, RequestDemoPayoutResponse,
  GetTelegramBotStatusResponse,
} from "@workspace/api-zod";
import { effects } from "../lib/effects";
import { getLiveState, connectToLive, stopLive, testLiveEffect } from "../lib/live";
import {
  DemoWalletError, createDemoAccount, getDemoWallet, topUpDemoWallet, requestDemoPayout,
} from "../lib/demo-wallet";
import { getTelegramBotStatus } from "../lib/telegram-bot";
import { getTelegramUserIdFromSession, TELEGRAM_SESSION_COOKIE } from "../lib/telegram-mini-app";
import { getOrCreateTelegramStudio } from "../lib/telegram-studios";

const router: IRouter = Router();
const starterEffectIds = ["rose", "heart", "fire", "star", "party", "clap", "rocket", "diamond"];
const allEffectIds = effects.map((effect) => effect.id);
const newGiftEffectIds = ["blowing-kiss", "gift-heart", "lion", "heart-on-fire"];
const previousEffectSets = [
  allEffectIds.filter((id) => !newGiftEffectIds.includes(id)),
  allEffectIds.filter((id) => !newGiftEffectIds.includes(id) && id !== "smiling-face-with-hearts"),
];
const creationLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many new workspaces. Please try again later." } });
const mutationLimit = rateLimit({ windowMs: 60000, limit: 90, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Please slow down and try again shortly." } });

router.get("/effects", (_req, res) => res.json(ListEffectsResponse.parse(effects)));

router.use("/studio", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Open EmojiLive directly to use your studio." });
    return;
  }
  if (req.method !== "GET" && !req.is("application/json") && Number(req.get("content-length") || 0) > 0) {
    res.status(415).json({ error: "Send changes as JSON." });
    return;
  }
  if (req.method === "GET") next();
  else mutationLimit(req, res, next);
});

async function workspace(req: Request, res: Response): Promise<StudioRecord> {
  const telegramUserId = getTelegramUserIdFromSession(
    req.cookies?.[TELEGRAM_SESSION_COOKIE],
    process.env["SESSION_SECRET"],
  );
  if (telegramUserId) return getOrCreateTelegramStudio(telegramUserId);

  // Anonymous device workspace, not a user account. Only a random capability is held in the cookie.
  let token = req.cookies?.emoji_workspace;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) token = undefined;
  if (token) {
    const id = createHash("sha256").update(token).digest("hex");
    const [existing] = await db.select().from(studiosTable).where(eq(studiosTable.id, id));
    if (existing) {
      // Expand untouched starter or all-effects setups to include new featured reactions.
      // Preserve a creator's custom selection.
      const isStarterSet = existing.enabledEffectIds.length === starterEffectIds.length
        && starterEffectIds.every((id) => existing.enabledEffectIds.includes(id));
      const hadAllPreviousEffects = previousEffectSets.some((previousIds) =>
        existing.enabledEffectIds.length === previousIds.length
        && previousIds.every((id) => existing.enabledEffectIds.includes(id)),
      );
      if ((isStarterSet || hadAllPreviousEffects) && allEffectIds.length > starterEffectIds.length) {
        const [expanded] = await db.update(studiosTable)
          .set({ enabledEffectIds: allEffectIds, updatedAt: new Date() })
          .where(eq(studiosTable.id, id))
          .returning();
        return expanded ?? existing;
      }
      return existing;
    }
  }
  await new Promise<void>((resolve, reject) => {
    creationLimit(req, res, (error?: unknown) => error ? reject(error) : resolve());
    res.once("finish", () => { if (res.statusCode === 429) reject(new Error("Workspace rate limit")); });
  });
  token = randomBytes(32).toString("hex");
  const id = createHash("sha256").update(token).digest("hex");
  const [studio] = await db.insert(studiosTable).values({ id, enabledEffectIds: allEffectIds }).returning();
  res.cookie("emoji_workspace", token, {
    httpOnly: true, secure: req.secure, sameSite: "lax", maxAge: 365 * 24 * 60 * 60 * 1000, path: "/api",
  });
  return studio!;
}

function studioPayload(studio: StudioRecord) {
  const { id: _id, updatedAt: _updated, ...settings } = studio;
  return { ...settings, connection: getLiveState(studio).connection };
}

router.get("/studio", async (req, res): Promise<void> => {
  const studio = await workspace(req, res);
  res.json(GetStudioResponse.parse(studioPayload(studio)));
});

router.patch("/studio", async (req, res): Promise<void> => {
  const body = UpdateStudioBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Check your username and effect settings." }); return; }
  if (body.data.enabledEffectIds?.some((id) => !effects.some((effect) => effect.id === id))) {
    res.status(400).json({ error: "Choose an available effect." }); return;
  }
  const studio = await workspace(req, res);
  const state = getLiveState(studio);
  if (body.data.username !== undefined && body.data.username !== studio.username) stopLive(state, "Username changed. Connect to the new account when you're LIVE.");
  const [saved] = await db.update(studiosTable).set({ ...body.data, updatedAt: new Date() }).where(eq(studiosTable.id, studio.id)).returning();
  res.json(UpdateStudioResponse.parse(studioPayload(saved!)));
});

router.post("/studio/connect", async (req, res): Promise<void> => {
  const studio = await workspace(req, res);
  res.json(ConnectLiveResponse.parse(await connectToLive(getLiveState(studio))));
});

router.delete("/studio/connect", async (req, res): Promise<void> => {
  const studio = await workspace(req, res);
  res.json(DisconnectLiveResponse.parse(stopLive(getLiveState(studio))));
});

router.post("/studio/test", async (req, res): Promise<void> => {
  const body = TestEffectBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Choose an effect to test." }); return; }
  const studio = await workspace(req, res);
  const event = testLiveEffect(getLiveState(studio), body.data.effectId, body.data.emoji);
  if (!event) { res.status(400).json({ error: body.data.effectId === "emoji" ? "Enter an emoji or a supported TikTok emoji code, such as [heart], to test it." : "That effect is not available." }); return; }
  res.json(TestEffectResponse.parse(event));
});

router.get("/studio/demo-wallet", async (req, res): Promise<void> => {
  const studio = await workspace(req, res);
  res.json(GetDemoWalletResponse.parse(await getDemoWallet(studio.id)));
});

router.post("/studio/demo-account", async (req, res): Promise<void> => {
  const body = CreateDemoAccountBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Enter a valid TikTok handle for this demo only." }); return; }
  const studio = await workspace(req, res);
  try {
    res.json(CreateDemoAccountResponse.parse(await createDemoAccount(studio.id, body.data.handle)));
  } catch (error) {
    if (error instanceof DemoWalletError) { res.status(error.status).json({ error: error.message }); return; }
    throw error;
  }
});

router.post("/studio/demo-wallet/topup", async (req, res): Promise<void> => {
  const body = TopUpDemoCoinsBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Choose the demo coin pack." }); return; }
  const studio = await workspace(req, res);
  try {
    res.json(TopUpDemoCoinsResponse.parse(await topUpDemoWallet(studio.id)));
  } catch (error) {
    if (error instanceof DemoWalletError) { res.status(error.status).json({ error: error.message }); return; }
    throw error;
  }
});

router.post("/studio/demo-wallet/payout", async (req, res): Promise<void> => {
  const body = RequestDemoPayoutBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Enter a valid demo payout amount." }); return; }
  const studio = await workspace(req, res);
  try {
    res.json(RequestDemoPayoutResponse.parse(await requestDemoPayout(studio.id, body.data.amount)));
  } catch (error) {
    if (error instanceof DemoWalletError) { res.status(error.status).json({ error: error.message }); return; }
    throw error;
  }
});

router.get("/studio/telegram-bot/status", (_req, res): void => {
  res.json(GetTelegramBotStatusResponse.parse(getTelegramBotStatus()));
});

router.get("/studio/events", async (req, res): Promise<void> => {
  const query = GetLiveEventsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: "Invalid event cursor." }); return; }
  const studio = await workspace(req, res);
  const state = getLiveState(studio);
  const events = state.events.filter((event) => event.id > (query.data.after ?? 0));
  res.json(GetLiveEventsResponse.parse({ events, cursor: state.cursor, connection: state.connection, liveCount: state.liveCount, testCount: state.testCount, chatCount: state.chatCount }));
});

export default router;
