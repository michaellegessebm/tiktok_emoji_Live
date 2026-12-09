var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/lib/demo-wallet.ts
import { and, asc, desc, eq, inArray, or, sql as sql2 } from "drizzle-orm";

// ../../lib/db/src/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

// ../../lib/db/src/schema/index.ts
var schema_exports = {};
__export(schema_exports, {
  demoAccountsTable: () => demoAccountsTable,
  demoTelegramLinksTable: () => demoTelegramLinksTable,
  demoTransactionsTable: () => demoTransactionsTable,
  insertDemoAccountSchema: () => insertDemoAccountSchema,
  insertDemoTelegramLinkSchema: () => insertDemoTelegramLinkSchema,
  insertDemoTransactionSchema: () => insertDemoTransactionSchema,
  insertStudioSchema: () => insertStudioSchema,
  studiosTable: () => studiosTable
});

// ../../lib/db/src/schema/studios.ts
import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
var studiosTable = pgTable("emoji_studios", {
  id: text("id").primaryKey(),
  username: text("username").notNull().default(""),
  enabledEffectIds: text("enabled_effect_ids").array().notNull().default(["rose", "heart", "fire", "star", "party", "clap", "rocket", "diamond"]),
  otherEmojisEnabled: boolean("other_emojis_enabled").notNull().default(true),
  duration: integer("duration").notNull().default(4),
  intensity: text("intensity").notNull().default("medium"),
  soundEnabled: boolean("sound_enabled").notNull().default(false),
  showUsername: boolean("show_username").notNull().default(true),
  background: text("background").notNull().default("midnight"),
  cooldown: integer("cooldown").notNull().default(3),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
var insertStudioSchema = createInsertSchema(studiosTable);

// ../../lib/db/src/schema/demo-wallet.ts
import { createInsertSchema as createInsertSchema2 } from "drizzle-zod";
import { check, integer as integer2, pgTable as pgTable2, serial, text as text2, timestamp as timestamp2 } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
var demoAccountsTable = pgTable2("emoji_demo_accounts", {
  workspaceId: text2("workspace_id").primaryKey().references(() => studiosTable.id, { onDelete: "cascade" }),
  handle: text2("handle").notNull(),
  normalizedHandle: text2("normalized_handle").notNull().unique(),
  balance: integer2("balance").notNull().default(1e3),
  giftBalance: integer2("gift_balance").notNull().default(0),
  createdAt: timestamp2("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  check("emoji_demo_accounts_balance_nonnegative", sql`${table.balance} >= 0`),
  check("emoji_demo_accounts_gift_balance_valid", sql`${table.giftBalance} >= 0 and ${table.giftBalance} <= ${table.balance}`)
]);
var demoTelegramLinksTable = pgTable2("emoji_demo_telegram_links", {
  telegramUserId: text2("telegram_user_id").primaryKey(),
  chatId: text2("chat_id").notNull(),
  workspaceId: text2("workspace_id").unique().references(() => demoAccountsTable.workspaceId, { onDelete: "cascade" }),
  pendingAction: text2("pending_action"),
  createdAt: timestamp2("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp2("updated_at", { withTimezone: true }).notNull().defaultNow()
});
var demoTransactionsTable = pgTable2("emoji_demo_transactions", {
  id: serial("id").primaryKey(),
  fromWorkspaceId: text2("from_workspace_id").references(() => demoAccountsTable.workspaceId),
  toWorkspaceId: text2("to_workspace_id").references(() => demoAccountsTable.workspaceId),
  kind: text2("kind").notNull(),
  amount: integer2("amount").notNull(),
  giftId: text2("gift_id"),
  sourceMessageId: text2("source_message_id").unique(),
  createdAt: timestamp2("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  check("emoji_demo_transactions_amount_positive", sql`${table.amount} > 0`),
  check("emoji_demo_transactions_kind_valid", sql`${table.kind} in ('demo_topup', 'demo_gift', 'demo_payout')`)
]);
var insertDemoAccountSchema = createInsertSchema2(demoAccountsTable).omit({ createdAt: true });
var insertDemoTelegramLinkSchema = createInsertSchema2(demoTelegramLinksTable).omit({ createdAt: true, updatedAt: true });
var insertDemoTransactionSchema = createInsertSchema2(demoTransactionsTable).omit({ id: true, createdAt: true });

// ../../lib/db/src/index.ts
var { Pool } = pg;
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?"
  );
}
var pool = new Pool({ connectionString: process.env.DATABASE_URL });
var db = drizzle(pool, { schema: schema_exports });

// src/lib/demo-wallet.ts
var DEMO_STARTER_COINS = 1e3;
var DEMO_TOPUP_COINS = 1e3;
var demoGifts = [
  { id: "rose", name: "Rose", emoji: "\u{1F339}", price: 10 },
  { id: "heart", name: "Heart", emoji: "\u2764\uFE0F", price: 20 },
  { id: "clap", name: "Clap", emoji: "\u{1F44F}", price: 25 },
  { id: "kiss", name: "Kiss", emoji: "\u{1F48B}", price: 30 }
];
var DemoWalletError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
  status;
};
function normalizeDemoHandle(handle) {
  return handle.trim().replace(/^@/, "").toLowerCase();
}
function parseDemoGiftComment(comment) {
  const match = comment.trim().match(/^!gift\s+(rose|heart|clap|kiss)$/i);
  if (!match) return void 0;
  const id = match[1].toLowerCase();
  return demoGifts.find((gift) => gift.id === id);
}
function isUniqueViolation(error) {
  let current = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : void 0;
  }
  return false;
}
async function getDemoWallet(workspaceId) {
  const [account] = await db.select().from(demoAccountsTable).where(eq(demoAccountsTable.workspaceId, workspaceId));
  if (!account) return { registered: false, handle: null, balance: 0, depositBalance: 0, giftBalance: 0, transactions: [] };
  const transactions = await db.select().from(demoTransactionsTable).where(or(
    eq(demoTransactionsTable.fromWorkspaceId, workspaceId),
    eq(demoTransactionsTable.toWorkspaceId, workspaceId)
  )).orderBy(desc(demoTransactionsTable.createdAt), desc(demoTransactionsTable.id)).limit(40);
  const counterpartyIds = [...new Set(transactions.flatMap((transaction) => [
    transaction.fromWorkspaceId,
    transaction.toWorkspaceId
  ]).filter((id) => Boolean(id) && id !== workspaceId))];
  const counterparties = counterpartyIds.length ? await db.select().from(demoAccountsTable).where(inArray(demoAccountsTable.workspaceId, counterpartyIds)) : [];
  const handles = new Map(counterparties.map((other) => [other.workspaceId, other.handle]));
  return {
    registered: true,
    handle: account.handle,
    balance: account.balance,
    depositBalance: account.balance - account.giftBalance,
    giftBalance: account.giftBalance,
    transactions: transactions.map((transaction) => ({
      id: transaction.id,
      kind: transaction.kind.replace(/^demo_/, ""),
      amount: transaction.amount,
      direction: transaction.toWorkspaceId === workspaceId ? "in" : "out",
      counterpartyHandle: transaction.fromWorkspaceId === workspaceId ? transaction.toWorkspaceId ? handles.get(transaction.toWorkspaceId) ?? null : null : transaction.fromWorkspaceId ? handles.get(transaction.fromWorkspaceId) ?? null : null,
      giftId: transaction.giftId,
      createdAt: transaction.createdAt
    }))
  };
}
async function createDemoAccount(workspaceId, handle) {
  const normalizedHandle = normalizeDemoHandle(handle);
  const [existing] = await db.select().from(demoAccountsTable).where(eq(demoAccountsTable.workspaceId, workspaceId));
  if (existing) {
    if (existing.normalizedHandle !== normalizedHandle) {
      throw new DemoWalletError(409, "This browser already has a demo account. Demo handles are not verified.");
    }
    return getDemoWallet(workspaceId);
  }
  try {
    await db.transaction(async (tx) => {
      await tx.insert(demoAccountsTable).values({
        workspaceId,
        handle: handle.trim().replace(/^@/, ""),
        normalizedHandle,
        balance: DEMO_STARTER_COINS
      });
      await tx.insert(demoTransactionsTable).values({
        toWorkspaceId: workspaceId,
        kind: "demo_topup",
        amount: DEMO_STARTER_COINS
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new DemoWalletError(409, "That demo handle is already registered in another browser.");
    throw error;
  }
  return getDemoWallet(workspaceId);
}
async function topUpDemoWallet(workspaceId, sourceMessageId) {
  try {
    await db.transaction(async (tx) => {
      const [account] = await tx.update(demoAccountsTable).set({ balance: sql2`${demoAccountsTable.balance} + ${DEMO_TOPUP_COINS}` }).where(and(eq(demoAccountsTable.workspaceId, workspaceId), sql2`${demoAccountsTable.balance} <= 99000`)).returning();
      if (!account) throw new DemoWalletError(409, "Register a demo handle first, or your demo balance reached its limit.");
      await tx.insert(demoTransactionsTable).values({
        toWorkspaceId: workspaceId,
        kind: "demo_topup",
        amount: DEMO_TOPUP_COINS,
        sourceMessageId: sourceMessageId ?? null
      });
    });
  } catch (error) {
    if (sourceMessageId && isUniqueViolation(error)) return getDemoWallet(workspaceId);
    throw error;
  }
  return getDemoWallet(workspaceId);
}
async function requestDemoPayout(workspaceId, amount, sourceMessageId) {
  try {
    await db.transaction(async (tx) => {
      const [account] = await tx.update(demoAccountsTable).set({
        balance: sql2`${demoAccountsTable.balance} - ${amount}`,
        giftBalance: sql2`${demoAccountsTable.giftBalance} - ${amount}`
      }).where(and(eq(demoAccountsTable.workspaceId, workspaceId), sql2`${demoAccountsTable.giftBalance} >= ${amount}`)).returning();
      if (!account) throw new DemoWalletError(409, "Only gift-earned demo coins can be withdrawn, and the balance must cover the amount.");
      await tx.insert(demoTransactionsTable).values({
        fromWorkspaceId: workspaceId,
        kind: "demo_payout",
        amount,
        sourceMessageId: sourceMessageId ?? null
      });
    });
  } catch (error) {
    if (sourceMessageId && isUniqueViolation(error)) return getDemoWallet(workspaceId);
    throw error;
  }
  return getDemoWallet(workspaceId);
}
async function transferDemoGift(input) {
  const senderHandle = normalizeDemoHandle(input.senderHandle);
  const streamerHandle = normalizeDemoHandle(input.streamerHandle);
  if (!senderHandle || !streamerHandle || senderHandle === streamerHandle || !input.sourceMessageId || input.sourceMessageId === "0") return false;
  try {
    return await db.transaction(async (tx) => {
      const accounts = await tx.select().from(demoAccountsTable).where(inArray(demoAccountsTable.normalizedHandle, [senderHandle, streamerHandle])).orderBy(asc(demoAccountsTable.workspaceId)).for("update");
      const sender = accounts.find((account) => account.normalizedHandle === senderHandle);
      const streamer = accounts.find((account) => account.normalizedHandle === streamerHandle);
      if (!sender || !streamer || sender.workspaceId === streamer.workspaceId || sender.balance < input.gift.price) return false;
      const senderDepositBalance = sender.balance - sender.giftBalance;
      const giftEarningsSpent = Math.max(0, input.gift.price - senderDepositBalance);
      await tx.update(demoAccountsTable).set({
        balance: sender.balance - input.gift.price,
        giftBalance: sender.giftBalance - giftEarningsSpent
      }).where(eq(demoAccountsTable.workspaceId, sender.workspaceId));
      await tx.update(demoAccountsTable).set({
        balance: streamer.balance + input.gift.price,
        giftBalance: streamer.giftBalance + input.gift.price
      }).where(eq(demoAccountsTable.workspaceId, streamer.workspaceId));
      await tx.insert(demoTransactionsTable).values({
        fromWorkspaceId: sender.workspaceId,
        toWorkspaceId: streamer.workspaceId,
        kind: "demo_gift",
        amount: input.gift.price,
        giftId: input.gift.id,
        sourceMessageId: input.sourceMessageId.slice(0, 180)
      });
      return true;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}
async function findDemoAccountByHandle(handle) {
  const normalizedHandle = normalizeDemoHandle(handle);
  const [account] = await db.select().from(demoAccountsTable).where(eq(demoAccountsTable.normalizedHandle, normalizedHandle));
  return account;
}
async function getTelegramLink(telegramUserId) {
  const [link] = await db.select().from(demoTelegramLinksTable).where(eq(demoTelegramLinksTable.telegramUserId, telegramUserId));
  return link;
}
async function setTelegramPendingAction(telegramUserId, chatId, pendingAction) {
  await db.insert(demoTelegramLinksTable).values({ telegramUserId, chatId, pendingAction }).onConflictDoUpdate({
    target: demoTelegramLinksTable.telegramUserId,
    set: { chatId, pendingAction, updatedAt: /* @__PURE__ */ new Date() }
  });
}
async function linkTelegramDemoAccount(telegramUserId, chatId, handle) {
  const account = await findDemoAccountByHandle(handle);
  if (!account) throw new DemoWalletError(404, "Create this demo profile in EmojiLive Wallet first.");
  const existing = await getTelegramLink(telegramUserId);
  if (existing?.workspaceId && existing.workspaceId !== account.workspaceId) {
    throw new DemoWalletError(409, "This Telegram account is already linked to another demo profile. Use /unlink first.");
  }
  try {
    await db.insert(demoTelegramLinksTable).values({ telegramUserId, chatId, workspaceId: account.workspaceId, pendingAction: null }).onConflictDoUpdate({
      target: demoTelegramLinksTable.telegramUserId,
      set: { chatId, workspaceId: account.workspaceId, pendingAction: null, updatedAt: /* @__PURE__ */ new Date() }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new DemoWalletError(409, "That demo profile is already linked to another Telegram account.");
    }
    throw error;
  }
  return account;
}
async function unlinkTelegramDemoAccount(telegramUserId) {
  await db.update(demoTelegramLinksTable).set({ workspaceId: null, pendingAction: null, updatedAt: /* @__PURE__ */ new Date() }).where(eq(demoTelegramLinksTable.telegramUserId, telegramUserId));
}
export {
  DEMO_STARTER_COINS,
  DEMO_TOPUP_COINS,
  DemoWalletError,
  createDemoAccount,
  demoGifts,
  findDemoAccountByHandle,
  getDemoWallet,
  getTelegramLink,
  linkTelegramDemoAccount,
  normalizeDemoHandle,
  parseDemoGiftComment,
  requestDemoPayout,
  setTelegramPendingAction,
  topUpDemoWallet,
  transferDemoGift,
  unlinkTelegramDemoAccount
};
