import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, demoAccountsTable, demoTelegramLinksTable, demoTransactionsTable } from "@workspace/db";

export const DEMO_STARTER_COINS = 1000;
export const DEMO_TOPUP_COINS = 1000;
export const demoGifts = [
  { id: "rose", name: "Rose", emoji: "🌹", price: 10 },
  { id: "heart", name: "Heart", emoji: "❤️", price: 20 },
  { id: "clap", name: "Clap", emoji: "👏", price: 25 },
  { id: "kiss", name: "Kiss", emoji: "💋", price: 30 },
] as const;

export type DemoGiftId = (typeof demoGifts)[number]["id"];

export class DemoWalletError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type TelegramPendingAction = "link_wallet" | "link_deposit" | "link_withdraw" | "withdraw_amount" | null;

export function normalizeDemoHandle(handle: string): string {
  return handle.trim().replace(/^@/, "").toLowerCase();
}

export function parseDemoGiftComment(comment: string) {
  const match = comment.trim().match(/^!gift\s+(rose|heart|clap|kiss)$/i);
  if (!match) return undefined;
  const id = match[1]!.toLowerCase() as DemoGiftId;
  return demoGifts.find((gift) => gift.id === id);
}

export function isUniqueViolation(error: unknown) {
  let current = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    if ("code" in current && (current as { code?: unknown }).code === "23505") return true;
    current = "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

export async function getDemoWallet(workspaceId: string) {
  const [account] = await db.select().from(demoAccountsTable).where(eq(demoAccountsTable.workspaceId, workspaceId));
  if (!account) return { registered: false, handle: null, balance: 0, depositBalance: 0, giftBalance: 0, transactions: [] };

  const transactions = await db.select().from(demoTransactionsTable)
    .where(or(
      eq(demoTransactionsTable.fromWorkspaceId, workspaceId),
      eq(demoTransactionsTable.toWorkspaceId, workspaceId),
    ))
    .orderBy(desc(demoTransactionsTable.createdAt), desc(demoTransactionsTable.id))
    .limit(40);
  const counterpartyIds = [...new Set(transactions.flatMap((transaction) => [
    transaction.fromWorkspaceId,
    transaction.toWorkspaceId,
  ]).filter((id): id is string => Boolean(id) && id !== workspaceId))];
  const counterparties = counterpartyIds.length
    ? await db.select().from(demoAccountsTable).where(inArray(demoAccountsTable.workspaceId, counterpartyIds))
    : [];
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
      direction: transaction.toWorkspaceId === workspaceId ? "in" as const : "out" as const,
      counterpartyHandle: transaction.fromWorkspaceId === workspaceId
        ? transaction.toWorkspaceId ? handles.get(transaction.toWorkspaceId) ?? null : null
        : transaction.fromWorkspaceId ? handles.get(transaction.fromWorkspaceId) ?? null : null,
      giftId: transaction.giftId,
      createdAt: transaction.createdAt,
    })),
  };
}

export async function createDemoAccount(workspaceId: string, handle: string) {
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
        balance: DEMO_STARTER_COINS,
      });
      await tx.insert(demoTransactionsTable).values({
        toWorkspaceId: workspaceId,
        kind: "demo_topup",
        amount: DEMO_STARTER_COINS,
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new DemoWalletError(409, "That demo handle is already registered in another browser.");
    throw error;
  }
  return getDemoWallet(workspaceId);
}

export async function topUpDemoWallet(workspaceId: string, sourceMessageId?: string) {
  try {
    await db.transaction(async (tx) => {
      const [account] = await tx.update(demoAccountsTable)
        .set({ balance: sql`${demoAccountsTable.balance} + ${DEMO_TOPUP_COINS}` })
        .where(and(eq(demoAccountsTable.workspaceId, workspaceId), sql`${demoAccountsTable.balance} <= 99000`))
        .returning();
      if (!account) throw new DemoWalletError(409, "Register a demo handle first, or your demo balance reached its limit.");
      await tx.insert(demoTransactionsTable).values({
        toWorkspaceId: workspaceId,
        kind: "demo_topup",
        amount: DEMO_TOPUP_COINS,
        sourceMessageId: sourceMessageId ?? null,
      });
    });
  } catch (error) {
    if (sourceMessageId && isUniqueViolation(error)) return getDemoWallet(workspaceId);
    throw error;
  }
  return getDemoWallet(workspaceId);
}

export async function requestDemoPayout(workspaceId: string, amount: number, sourceMessageId?: string) {
  try {
    await db.transaction(async (tx) => {
      const [account] = await tx.update(demoAccountsTable)
        .set({
          balance: sql`${demoAccountsTable.balance} - ${amount}`,
          giftBalance: sql`${demoAccountsTable.giftBalance} - ${amount}`,
        })
        .where(and(eq(demoAccountsTable.workspaceId, workspaceId), sql`${demoAccountsTable.giftBalance} >= ${amount}`))
        .returning();
      if (!account) throw new DemoWalletError(409, "Only gift-earned demo coins can be withdrawn, and the balance must cover the amount.");
      await tx.insert(demoTransactionsTable).values({
        fromWorkspaceId: workspaceId,
        kind: "demo_payout",
        amount,
        sourceMessageId: sourceMessageId ?? null,
      });
    });
  } catch (error) {
    if (sourceMessageId && isUniqueViolation(error)) return getDemoWallet(workspaceId);
    throw error;
  }
  return getDemoWallet(workspaceId);
}

export async function transferDemoGift(input: {
  senderHandle: string;
  streamerHandle: string;
  gift: (typeof demoGifts)[number];
  sourceMessageId: string;
}) {
  const senderHandle = normalizeDemoHandle(input.senderHandle);
  const streamerHandle = normalizeDemoHandle(input.streamerHandle);
  if (!senderHandle || !streamerHandle || senderHandle === streamerHandle || !input.sourceMessageId || input.sourceMessageId === "0") return false;

  try {
    return await db.transaction(async (tx) => {
      const accounts = await tx.select().from(demoAccountsTable)
        .where(inArray(demoAccountsTable.normalizedHandle, [senderHandle, streamerHandle]))
        .orderBy(asc(demoAccountsTable.workspaceId))
        .for("update");
      const sender = accounts.find((account) => account.normalizedHandle === senderHandle);
      const streamer = accounts.find((account) => account.normalizedHandle === streamerHandle);
      if (!sender || !streamer || sender.workspaceId === streamer.workspaceId || sender.balance < input.gift.price) return false;
      const senderDepositBalance = sender.balance - sender.giftBalance;
      const giftEarningsSpent = Math.max(0, input.gift.price - senderDepositBalance);

      await tx.update(demoAccountsTable).set({
        balance: sender.balance - input.gift.price,
        giftBalance: sender.giftBalance - giftEarningsSpent,
      })
        .where(eq(demoAccountsTable.workspaceId, sender.workspaceId));
      await tx.update(demoAccountsTable).set({
        balance: streamer.balance + input.gift.price,
        giftBalance: streamer.giftBalance + input.gift.price,
      })
        .where(eq(demoAccountsTable.workspaceId, streamer.workspaceId));
      await tx.insert(demoTransactionsTable).values({
        fromWorkspaceId: sender.workspaceId,
        toWorkspaceId: streamer.workspaceId,
        kind: "demo_gift",
        amount: input.gift.price,
        giftId: input.gift.id,
        sourceMessageId: input.sourceMessageId.slice(0, 180),
      });
      return true;
    });
  } catch (error) {
    // TikTok may redeliver a chat event; the unique source ID prevents double credit.
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

export async function findDemoAccountByHandle(handle: string) {
  const normalizedHandle = normalizeDemoHandle(handle);
  const [account] = await db.select().from(demoAccountsTable)
    .where(eq(demoAccountsTable.normalizedHandle, normalizedHandle));
  return account;
}

export async function getTelegramLink(telegramUserId: string) {
  const [link] = await db.select().from(demoTelegramLinksTable)
    .where(eq(demoTelegramLinksTable.telegramUserId, telegramUserId));
  return link;
}

export async function setTelegramPendingAction(
  telegramUserId: string,
  chatId: string,
  pendingAction: TelegramPendingAction,
) {
  await db.insert(demoTelegramLinksTable).values({ telegramUserId, chatId, pendingAction })
    .onConflictDoUpdate({
      target: demoTelegramLinksTable.telegramUserId,
      set: { chatId, pendingAction, updatedAt: new Date() },
    });
}

export async function linkTelegramDemoAccount(telegramUserId: string, chatId: string, handle: string) {
  const account = await findDemoAccountByHandle(handle);
  if (!account) throw new DemoWalletError(404, "Create this demo profile in EmojiLive Wallet first.");
  const existing = await getTelegramLink(telegramUserId);
  if (existing?.workspaceId && existing.workspaceId !== account.workspaceId) {
    throw new DemoWalletError(409, "This Telegram account is already linked to another demo profile. Use /unlink first.");
  }

  try {
    await db.insert(demoTelegramLinksTable)
      .values({ telegramUserId, chatId, workspaceId: account.workspaceId, pendingAction: null })
      .onConflictDoUpdate({
        target: demoTelegramLinksTable.telegramUserId,
        set: { chatId, workspaceId: account.workspaceId, pendingAction: null, updatedAt: new Date() },
      });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new DemoWalletError(409, "That demo profile is already linked to another Telegram account.");
    }
    throw error;
  }
  return account;
}

export async function unlinkTelegramDemoAccount(telegramUserId: string) {
  await db.update(demoTelegramLinksTable)
    .set({ workspaceId: null, pendingAction: null, updatedAt: new Date() })
    .where(eq(demoTelegramLinksTable.telegramUserId, telegramUserId));
}
