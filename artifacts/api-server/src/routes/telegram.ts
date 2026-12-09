import { Router, type IRouter } from "express";
import rateLimit from "express-rate-limit";
import {
  AuthenticateTelegramMiniAppBody,
  AuthenticateTelegramMiniAppResponse,
} from "@workspace/api-zod";
import { createTelegramSession, TELEGRAM_SESSION_COOKIE, TelegramInitDataError, verifyTelegramInitData } from "../lib/telegram-mini-app";
import { getOrCreateTelegramStudio } from "../lib/telegram-studios";

const router: IRouter = Router();
const authLimit = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many Telegram sign-in attempts. Please try again shortly." },
});

router.post("/telegram/auth", authLimit, async (req, res): Promise<void> => {
  const parsed = AuthenticateTelegramMiniAppBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Telegram launch data is required." });
    return;
  }

  const botToken = process.env["TELEGRAM_BOT_TOKEN"];
  const sessionSecret = process.env["SESSION_SECRET"];
  if (!botToken || !sessionSecret || sessionSecret.length < 32) {
    res.status(503).json({ error: "Telegram sign-in is not configured on this server." });
    return;
  }

  try {
    const { telegramUserId } = verifyTelegramInitData(parsed.data.initData, botToken);
    await getOrCreateTelegramStudio(telegramUserId);
    const cookie = createTelegramSession(telegramUserId, sessionSecret);
    res.cookie(TELEGRAM_SESSION_COOKIE, cookie, {
      httpOnly: true,
      secure: req.secure,
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/api",
    });
    res.status(200).json(AuthenticateTelegramMiniAppResponse.parse({ authenticated: true }));
  } catch (error) {
    if (error instanceof TelegramInitDataError) {
      res.status(401).json({ error: "Telegram sign-in could not be verified. Reopen EmojiLive from the bot." });
      return;
    }
    throw error;
  }
});

export default router;
