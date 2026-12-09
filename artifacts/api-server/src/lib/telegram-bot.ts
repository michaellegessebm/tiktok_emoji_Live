import { eq } from "drizzle-orm";
import { db, telegramUsersTable, type TelegramUser } from "@workspace/db";
import { logger } from "./logger";
import {
  DemoWalletError,
  DEMO_TOPUP_COINS,
  getDemoWallet,
  getTelegramLink,
  isUniqueViolation,
  linkTelegramDemoAccount,
  requestDemoPayout,
  setTelegramPendingAction,
  topUpDemoWallet,
  unlinkTelegramDemoAccount,
  type TelegramPendingAction,
} from "./demo-wallet";

type BotStatus = {
  state: "not_configured" | "starting" | "polling" | "blocked" | "error";
  message: string;
  username: string | null;
};

type TelegramUpdate = {
  update_id: number;
  message?: {
    text?: string;
    chat: { id: number; type: string };
    from?: { id: number; username?: string };
    contact?: { user_id?: number };
  };
};

type TelegramApiReply<T> = {
  ok: boolean;
  result?: T;
  error_code?: number;
};

class TelegramApiError extends Error {
  constructor(public status: number) {
    super(`Telegram Bot API request failed (${status}).`);
  }
}

const token = process.env["TELEGRAM_BOT_TOKEN"];
const mainMenu = {
  keyboard: [
    [{ text: "Open EmojiLive" }],
    [{ text: "Register" }, { text: "My account" }],
    [{ text: "Deposit" }, { text: "Withdraw" }],
    [{ text: "Demo wallet" }, { text: "Demo deposit" }, { text: "Demo withdrawal" }],
    [{ text: "Help" }],
  ],
  resize_keyboard: true,
};

function hasMiniAppUrl(): boolean {
  try {
    const url = new URL(process.env["TELEGRAM_MINI_APP_URL"] ?? "");
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const contactMenu = {
  keyboard: [
    [{ text: "Share my Telegram contact", request_contact: true }],
    [{ text: "Cancel" }],
  ],
  resize_keyboard: true,
  one_time_keyboard: true,
};
let started = false;
let status: BotStatus = token
  ? { state: "starting", message: "Starting the Telegram bot…", username: null }
  : { state: "not_configured", message: "Telegram bot token is not configured.", username: null };

export function getTelegramBotStatus(): BotStatus {
  return { ...status };
}

async function callTelegram<T>(method: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!token) throw new TelegramApiError(0);
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(method === "getUpdates" ? 35_000 : 12_000),
  });
  const body = await response.json().catch(() => undefined) as TelegramApiReply<T> | undefined;
  if (!response.ok || !body?.ok || body.result === undefined) {
    throw new TelegramApiError(body?.error_code ?? response.status);
  }
  return body.result;
}

function commandName(text: string) {
  return (text.trim().split(/\s+/, 1)[0] ?? "").split("@", 1)[0]!.toLowerCase();
}

function buttonCommand(text: string) {
  const buttons: Record<string, string> = {
    register: "/register",
    "my account": "/account",
    deposit: "/deposit",
    withdraw: "/withdraw",
    "demo wallet": "/demo_wallet",
    "demo deposit": "/demo_deposit",
    "demo withdrawal": "/demo_withdraw",
    help: "/help",
  };
  return buttons[text.toLowerCase()] ?? text;
}

function isLinkPendingAction(value: string | null | undefined): value is "link_wallet" | "link_deposit" | "link_withdraw" {
  return value === "link_wallet" || value === "link_deposit" || value === "link_withdraw";
}

function demoWalletSummary(wallet: Awaited<ReturnType<typeof getDemoWallet>>) {
  return [
    `Demo wallet${wallet.handle ? ` for @${wallet.handle}` : ""}`,
    `Gift-earned demo coins (withdrawable in demo): ${wallet.giftBalance.toLocaleString()}`,
    `Deposited demo coins (not withdrawable): ${wallet.depositBalance.toLocaleString()}`,
    `Total demo balance: ${wallet.balance.toLocaleString()}`,
    "",
    "No real money is accepted or sent.",
  ].join("\n");
}

async function sendMessage(chatId: string, text: string, replyMarkup: Record<string, unknown> = mainMenu) {
  await callTelegram("sendMessage", { chat_id: chatId, text: text.slice(0, 4000), reply_markup: replyMarkup });
}

async function getRegisteredTelegramUser(telegramUserId: string) {
  const [user] = await db.select().from(telegramUsersTable)
    .where(eq(telegramUsersTable.telegramUserId, telegramUserId));
  return user;
}

function isRegistered(
  user: TelegramUser | undefined,
): user is TelegramUser & { contactVerifiedAt: Date; tiktokHandle: string } {
  return Boolean(user?.telegramUsername && user.contactVerifiedAt && user.tiktokHandle);
}

async function beginRegistration(telegramUserId: string, chatId: string, telegramUsername?: string) {
  if (!telegramUsername) {
    await sendMessage(chatId, "Set a Telegram username in your Telegram profile, then tap Register again.");
    return;
  }
  await db.insert(telegramUsersTable)
    .values({ telegramUserId, telegramUsername, chatId, registrationState: "share_contact" })
    .onConflictDoUpdate({
      target: telegramUsersTable.telegramUserId,
      set: {
        telegramUsername,
        chatId,
        contactVerifiedAt: null,
        tiktokHandle: null,
        normalizedTikTokHandle: null,
        registrationState: "share_contact",
        updatedAt: new Date(),
      },
    });
  await sendMessage(
    chatId,
    "Welcome to EmojiLive. Tap Share my Telegram contact so I can verify this Telegram account. I store the verification status, not your phone number.",
    contactMenu,
  );
}

async function saveTikTokHandle(telegramUserId: string, chatId: string, handleInput: string) {
  const handle = handleInput.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_.]{1,24}$/.test(handle)) {
    await sendMessage(chatId, "Send a TikTok username with 1–24 letters, numbers, dots, or underscores.");
    return;
  }
  const user = await getRegisteredTelegramUser(telegramUserId);
  if (!user?.contactVerifiedAt || !user.telegramUsername) {
    await sendMessage(chatId, "Tap Register first, then share your own Telegram contact.");
    return;
  }
  try {
    await db.update(telegramUsersTable)
      .set({
        tiktokHandle: handle,
        normalizedTikTokHandle: handle.toLowerCase(),
        registrationState: null,
        updatedAt: new Date(),
      })
      .where(eq(telegramUsersTable.telegramUserId, telegramUserId));
  } catch (error) {
    if (isUniqueViolation(error)) {
      await sendMessage(chatId, "That TikTok handle is already linked to another Telegram registration.");
      return;
    }
    throw error;
  }
  await sendMessage(
    chatId,
    `Registration complete for @${handle}. Your Telegram account and shared contact were confirmed; the TikTok handle is saved but is not verified by TikTok.`,
    mainMenu,
  );
}

async function showTelegramAccount(telegramUserId: string, chatId: string) {
  const user = await getRegisteredTelegramUser(telegramUserId);
  if (!isRegistered(user)) {
    await sendMessage(chatId, "Your account is not registered yet. Tap Register to continue.");
    return;
  }
  await sendMessage(
    chatId,
    [
      "EmojiLive account",
      `Telegram: @${user.telegramUsername}`,
      "Contact: verified through Telegram (phone number not stored)",
      `TikTok: @${user.tiktokHandle} (not verified)`,
      "",
      "Real deposits and cash-outs are currently unavailable.",
    ].join("\n"),
  );
}

async function requireLink(chatId: string, telegramUserId: string, pending: TelegramPendingAction) {
  await setTelegramPendingAction(telegramUserId, chatId, pending);
  await sendMessage(chatId, "Send the TikTok-style handle used in your EmojiLive demo profile (with or without @). This does not verify TikTok ownership.");
}

async function completeLink(update: TelegramUpdate, chatId: string, telegramUserId: string, text: string, pending: TelegramPendingAction) {
  const handle = text.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_.]{1,24}$/.test(handle)) {
    await sendMessage(chatId, "That handle format is not valid. Send 1–24 letters, numbers, dots, or underscores.");
    return;
  }

  try {
    const account = await linkTelegramDemoAccount(telegramUserId, chatId, handle);
    if (pending === "link_deposit") {
      await topUpDemoWallet(account.workspaceId, `telegram-update-${update.update_id}`);
      await setTelegramPendingAction(telegramUserId, chatId, null);
      await sendMessage(chatId, `Linked @${account.handle}. Added ${DEMO_TOPUP_COINS} free demo deposit coins. They cannot be withdrawn. Use /demo_wallet to check balances.`);
      return;
    }

    const wallet = await getDemoWallet(account.workspaceId);
    if (pending === "link_withdraw") {
      if (wallet.giftBalance < 1) {
        await setTelegramPendingAction(telegramUserId, chatId, null);
        await sendMessage(chatId, `Linked @${account.handle}. There are no gift-earned demo coins to withdraw. Deposited coins cannot be withdrawn.`);
        return;
      }
      await setTelegramPendingAction(telegramUserId, chatId, "withdraw_amount");
      await sendMessage(chatId, `Linked @${account.handle}. Enter the amount to simulate withdrawing from your ${wallet.giftBalance} gift-earned demo coins. Deposited coins are excluded.`);
      return;
    }

    await setTelegramPendingAction(telegramUserId, chatId, null);
    await sendMessage(chatId, demoWalletSummary(wallet));
  } catch (error) {
    if (error instanceof DemoWalletError) {
      await sendMessage(chatId, error.message);
      return;
    }
    throw error;
  }
}

async function simulateWithdrawal(chatId: string, telegramUserId: string, amountText: string, updateId: number) {
  const amount = Number(amountText.trim());
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10_000) {
    await sendMessage(chatId, "Enter a whole number from 1 to 10,000 demo coins, or send /cancel.");
    return;
  }

  const link = await getTelegramLink(telegramUserId);
  if (!link?.workspaceId) {
    await sendMessage(chatId, "Your Telegram account is not linked. Use /demo_withdraw again to link a demo profile.");
    return;
  }
  try {
    const wallet = await requestDemoPayout(link.workspaceId, amount, `telegram-update-${updateId}`);
    await setTelegramPendingAction(telegramUserId, chatId, null);
    await sendMessage(chatId, `Simulated withdrawal recorded: ${amount} gift-earned demo coins. No money was sent.\n\n${demoWalletSummary(wallet)}`);
  } catch (error) {
    await setTelegramPendingAction(telegramUserId, chatId, null);
    await sendMessage(chatId, error instanceof DemoWalletError ? error.message : "The demo request failed. Please try again.");
  }
}

async function handleUpdate(update: TelegramUpdate) {
  const message = update.message;
  if (!message || message.chat.type !== "private" || !message.from) return;

  const chatId = String(message.chat.id);
  const telegramUserId = String(message.from.id);
  const rawText = message.text?.trim().slice(0, 1024) ?? "";
  let link = await getTelegramLink(telegramUserId);
  let user = await getRegisteredTelegramUser(telegramUserId);
  if (user && message.from.username && user.telegramUsername !== message.from.username) {
    await db.update(telegramUsersTable)
      .set({ telegramUsername: message.from.username, chatId, updatedAt: new Date() })
      .where(eq(telegramUsersTable.telegramUserId, telegramUserId));
    user = { ...user, telegramUsername: message.from.username, chatId };
  }

  if (message.contact) {
    if (user?.registrationState !== "share_contact") {
      await sendMessage(chatId, "Tap Register before sharing a contact.");
      return;
    }
    if (message.contact.user_id !== message.from.id) {
      await sendMessage(chatId, "Please use the button to share your own Telegram contact.", contactMenu);
      return;
    }
    await db.update(telegramUsersTable)
      .set({ contactVerifiedAt: new Date(), registrationState: "tiktok_handle", updatedAt: new Date() })
      .where(eq(telegramUsersTable.telegramUserId, telegramUserId));
    await sendMessage(chatId, "Contact verified. Send your TikTok username next. It will be stored as unverified.", mainMenu);
    return;
  }

  if (!rawText) return;
  const text = buttonCommand(rawText);
  const command = commandName(text);

  if (command === "/cancel") {
    await setTelegramPendingAction(telegramUserId, chatId, null);
    if (user) {
      await db.update(telegramUsersTable)
        .set({ registrationState: null, updatedAt: new Date() })
        .where(eq(telegramUsersTable.telegramUserId, telegramUserId));
    }
    await sendMessage(chatId, "Cancelled. Use Register to restart or Help to see the buttons.");
    return;
  }

  if (command === "/start") {
    user = await getRegisteredTelegramUser(telegramUserId);
    await sendMessage(
      chatId,
      isRegistered(user)
        ? `Welcome back to EmojiLive, @${user.telegramUsername}. Choose an option below.`
        : "Welcome to EmojiLive. Register with your Telegram username, share your own contact, then enter your TikTok username.",
    );
    return;
  }

  if (command === "/app" || text === "Open EmojiLive") {
    if (!hasMiniAppUrl()) {
      await sendMessage(chatId, "The EmojiLive Mini App link is not configured yet.");
      return;
    }
    await sendMessage(
      chatId,
      "Now tap the EmojiLive button beside the message box to open your personal studio.",
      { remove_keyboard: true },
    );
    return;
  }

  if (command === "/register") {
    await beginRegistration(telegramUserId, chatId, message.from.username);
    return;
  }

  if (user?.registrationState === "tiktok_handle" && !text.startsWith("/")) {
    await saveTikTokHandle(telegramUserId, chatId, text);
    return;
  }

  if (user?.registrationState === "share_contact" && !text.startsWith("/")) {
    await sendMessage(chatId, "Tap Share my Telegram contact so I can verify this account.", contactMenu);
    return;
  }

  if (isLinkPendingAction(link?.pendingAction) && !text.startsWith("/")) {
    await completeLink(update, chatId, telegramUserId, text, link.pendingAction);
    return;
  }

  if (link?.pendingAction === "withdraw_amount" && !text.startsWith("/")) {
    await simulateWithdrawal(chatId, telegramUserId, text, update.update_id);
    return;
  }

  if (command === "/help") {
    await sendMessage(chatId, [
      "EmojiLive account and wallet",
      "Register: Telegram username + your shared contact + TikTok handle (the TikTok handle is not verified).",
      "/account shows your registered details.",
      "/deposit and /withdraw are unavailable until real payment and payout providers are connected.",
      "/demo_wallet, /demo_deposit, and /demo_withdraw are simulation-only.",
      "/cancel stops a prompt. /unlink removes the demo wallet link.",
      "",
      "No real payment is accepted or sent by this bot.",
    ].join("\n"));
    return;
  }

  if (command === "/account") {
    await showTelegramAccount(telegramUserId, chatId);
    return;
  }

  if (command === "/deposit") {
    await sendMessage(chatId, "Real deposits are disabled because no supported payment provider is connected. Chapa was not available here; no payment was taken. Use Demo deposit to test the wallet.");
    return;
  }

  if (command === "/withdraw") {
    await sendMessage(chatId, "Real cash-outs are disabled because no payout provider is connected. Deposited credits are never withdrawable; only gift earnings may qualify when real payouts are configured.");
    return;
  }

  if (command === "/unlink") {
    await unlinkTelegramDemoAccount(telegramUserId);
    await sendMessage(chatId, "Your Telegram account was unlinked from its demo wallet. Your registration remains active.");
    return;
  }

  if (command === "/demo_wallet") {
    if (!link?.workspaceId) {
      await requireLink(chatId, telegramUserId, "link_wallet");
      return;
    }
    await sendMessage(chatId, demoWalletSummary(await getDemoWallet(link.workspaceId)));
    return;
  }

  if (command === "/demo_deposit") {
    if (!link?.workspaceId) {
      await requireLink(chatId, telegramUserId, "link_deposit");
      return;
    }
    const wallet = await topUpDemoWallet(link.workspaceId, `telegram-update-${update.update_id}`);
    await sendMessage(chatId, `Added ${DEMO_TOPUP_COINS} free demo deposit coins. These cannot be withdrawn.\n\n${demoWalletSummary(wallet)}`);
    return;
  }

  if (command === "/demo_withdraw") {
    if (!link?.workspaceId) {
      await requireLink(chatId, telegramUserId, "link_withdraw");
      return;
    }
    const wallet = await getDemoWallet(link.workspaceId);
    if (wallet.giftBalance < 1) {
      await sendMessage(chatId, "There are no gift-earned demo coins to withdraw. Deposited coins cannot be withdrawn.");
      return;
    }
    const amount = text.split(/\s+/)[1];
    if (amount) {
      await simulateWithdrawal(chatId, telegramUserId, amount, update.update_id);
      return;
    }
    await setTelegramPendingAction(telegramUserId, chatId, "withdraw_amount");
    await sendMessage(chatId, `Enter the amount to simulate withdrawing from your ${wallet.giftBalance} gift-earned demo coins. Deposited coins are excluded. Send /cancel to stop.`);
    return;
  }

  await sendMessage(chatId, "I didn't recognize that command. Choose a button or tap Help.");
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function pollUpdates() {
  let offset = 0;
  while (true) {
    try {
      const updates = await callTelegram<TelegramUpdate[]>("getUpdates", {
        offset,
        timeout: 25,
        allowed_updates: ["message"],
      });
      for (const update of updates) {
        offset = Math.max(offset, update.update_id + 1);
        try {
          await handleUpdate(update);
        } catch (error) {
          logger.warn({ kind: error instanceof Error ? error.name : "Unknown" }, "Telegram demo wallet update failed");
        }
      }
    } catch (error) {
      const errorCode = error instanceof TelegramApiError ? error.status : 0;
      if (errorCode === 409) {
        status = { ...status, state: "blocked", message: "Telegram reports another poller or webhook is using this bot." };
        logger.error("Telegram bot polling conflict; polling stopped");
        return;
      }
      logger.warn({ status: errorCode || undefined }, "Telegram polling failed; retrying");
      await wait(5000);
    }
  }
}

export async function startTelegramBot() {
  if (started || !token) return;
  started = true;
  const ownerEnvironment = process.env["TELEGRAM_BOT_ENVIRONMENT"] ?? "development";
  if (process.env["NODE_ENV"] !== ownerEnvironment) {
    status = {
      state: "blocked",
      message: `Telegram bot polling is assigned to ${ownerEnvironment}; this server will not poll.`,
      username: null,
    };
    return;
  }
  status = { state: "starting", message: "Checking Telegram bot setup…", username: null };
  try {
    const webhook = await callTelegram<{ url: string }>("getWebhookInfo");
    if (webhook.url) {
      status = { state: "blocked", message: "This bot already has a webhook configured; the app did not replace it.", username: null };
      logger.warn("Telegram bot has a webhook; polling was not started");
      return;
    }
    const bot = await callTelegram<{ username?: string }>("getMe");
    await callTelegram<boolean>("setMyCommands", {
      commands: [
        { command: "start", description: "Start EmojiLive registration" },
        { command: "app", description: "Open the EmojiLive Mini App" },
        { command: "register", description: "Register Telegram contact and TikTok handle" },
        { command: "account", description: "Show registered account details" },
        { command: "deposit", description: "Real deposits are currently unavailable" },
        { command: "withdraw", description: "Real withdrawals are currently unavailable" },
        { command: "demo_wallet", description: "Show demo wallet balances" },
        { command: "demo_deposit", description: "Add free demo deposit coins" },
        { command: "demo_withdraw", description: "Simulate withdrawing gift-earned demo coins" },
        { command: "cancel", description: "Cancel the current prompt" },
        { command: "unlink", description: "Unlink this demo wallet" },
        { command: "help", description: "Show the bot commands" },
      ],
    });
    const miniAppUrl = process.env["TELEGRAM_MINI_APP_URL"];
    if (miniAppUrl) {
      try {
        const parsedUrl = new URL(miniAppUrl);
        if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
          logger.warn("Telegram Mini App URL must be a public HTTPS URL; the menu button was not changed");
        } else {
          await callTelegram<boolean>("setChatMenuButton", {
            menu_button: {
              type: "web_app",
              text: "EmojiLive",
              web_app: { url: parsedUrl.toString() },
            },
          });
        }
      } catch (error) {
        const errorCode = error instanceof TelegramApiError ? error.status : undefined;
        logger.warn({ status: errorCode }, "Could not configure the Telegram Mini App menu button");
      }
    }
    status = {
      state: "polling",
      message: "Telegram registration and demo wallet commands are connected; payments are not.",
      username: bot.username ?? null,
    };
    logger.info("Telegram demo wallet bot connected");
    void pollUpdates();
  } catch (error) {
    const errorCode = error instanceof TelegramApiError ? error.status : 0;
    status = { state: "error", message: "Could not start the Telegram bot. Check the saved token and bot setup.", username: null };
    logger.error({ status: errorCode || undefined }, "Telegram demo wallet bot failed to start");
  }
}
