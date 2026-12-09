import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_INIT_DATA_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;
const TELEGRAM_SESSION_SECONDS = 30 * 24 * 60 * 60;
export const TELEGRAM_SESSION_COOKIE = "emoji_telegram_session";

export class TelegramInitDataError extends Error {
  constructor() {
    super("Telegram launch data could not be verified.");
    this.name = "TelegramInitDataError";
  }
}

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  nowMs = Date.now(),
): { telegramUserId: string } {
  const params = new URLSearchParams(initData);
  const entries = [...params.entries()];
  if (entries.length === 0 || new Set(entries.map(([key]) => key)).size !== entries.length) {
    throw new TelegramInitDataError();
  }

  const receivedHash = params.get("hash");
  if (!receivedHash || !/^[a-f\d]{64}$/i.test(receivedHash)) {
    throw new TelegramInitDataError();
  }
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expectedHash = createHmac("sha256", secretKey).update(dataCheckString).digest();
  const receivedHashBytes = Buffer.from(receivedHash, "hex");
  if (
    receivedHashBytes.length !== expectedHash.length
    || !timingSafeEqual(receivedHashBytes, expectedHash)
  ) {
    throw new TelegramInitDataError();
  }

  const authDate = Number(params.get("auth_date"));
  const nowSeconds = Math.floor(nowMs / 1000);
  if (
    !Number.isSafeInteger(authDate)
    || authDate <= 0
    || authDate > nowSeconds + MAX_FUTURE_SKEW_SECONDS
    || nowSeconds - authDate > MAX_INIT_DATA_AGE_SECONDS
  ) {
    throw new TelegramInitDataError();
  }

  let user: unknown;
  try {
    user = JSON.parse(params.get("user") ?? "null");
  } catch {
    throw new TelegramInitDataError();
  }
  if (!user || typeof user !== "object" || !("id" in user)) {
    throw new TelegramInitDataError();
  }

  const id = user.id;
  if (
    (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0)
    && (typeof id !== "string" || !/^\d{1,20}$/.test(id) || BigInt(id) <= 0n)
  ) {
    throw new TelegramInitDataError();
  }

  return { telegramUserId: String(id) };
}

export function createTelegramSession(
  telegramUserId: string,
  sessionSecret: string,
  nowMs = Date.now(),
): string {
  const expiresAt = Math.floor(nowMs / 1000) + TELEGRAM_SESSION_SECONDS;
  const payload = `${telegramUserId}.${expiresAt}`;
  const signature = createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function getTelegramUserIdFromSession(
  sessionCookie: unknown,
  sessionSecret: string | undefined,
  nowMs = Date.now(),
): string | null {
  if (typeof sessionCookie !== "string" || !sessionSecret || sessionSecret.length < 32) {
    return null;
  }

  const parts = sessionCookie.split(".");
  if (parts.length !== 3) return null;
  const [telegramUserId, expiresAtText, signature] = parts;
  if (!/^\d{1,20}$/.test(telegramUserId!)) return null;
  if (!/^\d{10,12}$/.test(expiresAtText!)) return null;
  if (!/^[A-Za-z\d_-]{40,50}$/.test(signature!)) return null;

  const expiresAt = Number(expiresAtText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(nowMs / 1000)) return null;

  const payload = `${telegramUserId}.${expiresAtText}`;
  const expected = createHmac("sha256", sessionSecret).update(payload).digest();
  const received = Buffer.from(signature!, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  return telegramUserId!;
}
