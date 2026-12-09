import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  createTelegramSession,
  getTelegramUserIdFromSession,
  verifyTelegramInitData,
} from "./telegram-mini-app.ts";

const testToken = "123456:test-token-for-unit-tests-only";
const testNow = 1_700_000_000_000;

function signInitData(fields, botToken = testToken) {
  const dataCheckString = Object.entries(fields)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

test("accepts fresh Telegram launch data with the signed Telegram user ID", () => {
  const initData = signInitData({
    auth_date: String(Math.floor(testNow / 1000)),
    query_id: "test-query-id",
    user: JSON.stringify({ id: 123456789, first_name: "Test" }),
  });

  assert.deepEqual(verifyTelegramInitData(initData, testToken, testNow), {
    telegramUserId: "123456789",
  });
});

test("rejects tampered, duplicated, expired, and future launch data", () => {
  const freshFields = {
    auth_date: String(Math.floor(testNow / 1000)),
    user: JSON.stringify({ id: 123456789 }),
  };
  const signed = signInitData(freshFields);

  assert.throws(
    () => verifyTelegramInitData(signed.replace("123456789", "987654321"), testToken, testNow),
  );
  assert.throws(() => verifyTelegramInitData(`${signed}&auth_date=${freshFields.auth_date}`, testToken, testNow));
  assert.throws(() => verifyTelegramInitData(
    signInitData({ ...freshFields, auth_date: String(Math.floor(testNow / 1000) - 86_401) }),
    testToken,
    testNow,
  ));
  assert.throws(() => verifyTelegramInitData(
    signInitData({ ...freshFields, auth_date: String(Math.floor(testNow / 1000) + 61) }),
    testToken,
    testNow,
  ));
});

test("issues a signed session and rejects tampering or expiration", () => {
  const sessionSecret = "a-session-secret-long-enough-for-tests";
  const session = createTelegramSession("123456789", sessionSecret, testNow);

  assert.equal(getTelegramUserIdFromSession(session, sessionSecret, testNow), "123456789");
  assert.equal(getTelegramUserIdFromSession(`${session}x`, sessionSecret, testNow), null);
  assert.equal(
    getTelegramUserIdFromSession(session, sessionSecret, testNow + 30 * 24 * 60 * 60 * 1000),
    null,
  );
});
