import { TikTokLiveConnection, WebcastEvent, ControlEvent } from "tiktok-live-connector";
import type { StudioRecord } from "@workspace/db";
import { effects, extractEmojis } from "./effects";
import { processComment } from "./comment-events";
import { expandTikTokEmojiCodes } from "./tiktok-emojis";
import { parseDemoGiftComment, transferDemoGift } from "./demo-wallet";
import { logger } from "./logger";

type Connection = { status: "disconnected" | "connecting" | "connected" | "error"; message: string };
type LiveEvent = { id: number; effectId: string; username: string; comment: string; source: "test" | "live" | "demo"; createdAt: string; emoji?: string };
type LiveState = {
  connection: Connection;
  client?: TikTokLiveConnection;
  events: LiveEvent[];
  cursor: number;
  liveCount: number;
  testCount: number;
  chatCount: number;
  settings: StudioRecord;
  lastSeen: number;
  lastConnect: number;
  lastEffect: number;
  seenMessages: Set<string>;
};

const states = new Map<string, LiveState>();
const idle = (): Connection => ({ status: "disconnected", message: "Connect your TikTok LIVE, or try a test effect." });

export function getLiveState(settings: StudioRecord): LiveState {
  let state = states.get(settings.id);
  if (!state) {
    state = { connection: idle(), events: [], cursor: Date.now() * 1000, liveCount: 0, testCount: 0, chatCount: 0, settings, lastSeen: Date.now(), lastConnect: 0, lastEffect: 0, seenMessages: new Set() };
    states.set(settings.id, state);
  }
  state.settings = settings;
  state.lastSeen = Date.now();
  return state;
}

export function stopLive(state: LiveState, message = "Disconnected from TikTok LIVE.") {
  const client = state.client;
  state.client = undefined;
  state.connection = { status: "disconnected", message };
  if (client) {
    try { client.disconnect(); } catch { /* Already closed. */ }
  }
  return state.connection;
}

export function addEvent(state: LiveState, effectId: string, username: string, comment: string, source: "test" | "live" | "demo", emoji?: string): LiveEvent {
  const event: LiveEvent = { id: ++state.cursor, effectId, username: username.slice(0, 40), comment: comment.slice(0, 200), source, createdAt: new Date().toISOString(), ...(emoji ? { emoji } : {}) };
  state.events.push(event);
  if (state.events.length > 50) state.events.shift();
  if (source === "test") state.testCount++;
  else state.liveCount++;
  return event;
}

function addChatEvent(state: LiveState, username: string, comment: string): LiveEvent {
  const event: LiveEvent = {
    id: ++state.cursor,
    effectId: "chat",
    username: username.slice(0, 40),
    comment: comment.slice(0, 200),
    source: "live",
    createdAt: new Date().toISOString(),
  };
  state.events.push(event);
  if (state.events.length > 50) state.events.shift();
  return event;
}

function connectionMessage(error: unknown) {
  const text = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (/not live|offline|isn.t online|not online/.test(text)) return "TikTok reports that this account isn't LIVE. Start a LIVE on this exact username, then reconnect.";
  if (/room.*not|user.*not|room.*id/.test(text)) return "TikTok couldn't find this LIVE room. Check the exact @username and that its LIVE is public.";
  if (/sign|euler|api.key|quota|rate.limit|429/.test(text)) return "TikTok's comment service is unavailable or rate-limited. Try again later. Test effects still work.";
  if (/timeout|timed out/.test(text)) return "TikTok took too long to respond. Check that you're LIVE, then try again.";
  return "Couldn't connect to TikTok comments. Check the username and that you're LIVE, then retry. TikTok may be blocking unofficial connections.";
}

export async function connectToLive(state: LiveState): Promise<Connection> {
  if (state.connection.status === "connecting" || state.connection.status === "connected") return state.connection;
  if (!state.settings.username) return state.connection = { status: "error", message: "Enter and save your TikTok username first." };
  if (Date.now() - state.lastConnect < 15000) return state.connection = { status: "error", message: "Please wait 15 seconds between connection attempts." };
  const active = [...states.values()].filter((s) => s.client).length;
  if (active >= 25) return state.connection = { status: "error", message: "The comment service is busy. Please try again shortly." };
  state.lastConnect = Date.now();
  state.connection = { status: "connecting", message: "Looking for your TikTok LIVE…" };
  const client = new TikTokLiveConnection(state.settings.username, { processInitialData: false });
  state.client = client;
  client.on(ControlEvent.ERROR, (payload: { exception?: unknown; info?: string }) => {
    if (state.client !== client) return;
    // connect() rejects with the original exception; let its catch report the
    // actual reason instead of replacing it with a generic event error.
    if (state.connection.status === "connecting") return;
    // An unsupported unrelated packet should not close an otherwise working
    // chat socket. Transport errors still end the connection explicitly.
    if (/decod|process decoded/i.test(payload?.info ?? "")) {
      logger.warn("TikTok ignored a message that could not be decoded");
      return;
    }
    stopLive(state);
    state.connection = { status: "error", message: connectionMessage(payload?.exception ?? payload) };
  });
  client.on(ControlEvent.DISCONNECTED, () => {
    if (state.client !== client) return;
    state.client = undefined;
    state.connection = { status: "disconnected", message: "TikTok disconnected. Check your LIVE and reconnect to resume effects." };
  });
  client.on(WebcastEvent.STREAM_END, () => {
    if (state.client === client) stopLive(state, "Your TikTok LIVE has ended.");
  });
  let loggedChat = false;
  let loggedEffect = false;
  client.on(WebcastEvent.CHAT, (data) => {
    if (state.client !== client) return;
    const comment = String(data.content ?? "");
    const previousChatCount = state.chatCount;
    const effect = processComment(state, comment, data.common?.msgId);
    if (!loggedChat) {
      loggedChat = true;
      logger.info("TikTok LIVE chat messages are arriving");
    }
    const username = data.user?.displayId || data.user?.nickname || "viewer";
    const senderHandle = data.user?.displayId;
    const demoGift = parseDemoGiftComment(comment);
    if (demoGift && senderHandle) {
      void transferDemoGift({
        senderHandle,
        streamerHandle: state.settings.username,
        gift: demoGift,
        sourceMessageId: String(data.common?.msgId ?? ""),
      }).then((transferred) => {
        if (transferred && state.client === client) {
          addEvent(state, demoGift.id, senderHandle, comment, "demo", demoGift.emoji);
        }
      }).catch((error) => {
        logger.warn({ kind: error instanceof Error ? error.name : "Unknown" }, "Demo gift transfer failed");
      });
    }
    if (!effect) {
      if (state.chatCount > previousChatCount) addChatEvent(state, username, expandTikTokEmojiCodes(comment));
      return;
    }
    if (!loggedEffect) {
      loggedEffect = true;
      logger.info({ effectId: effect.id }, "TikTok LIVE emoji comment matched an effect");
    }
    addEvent(state, effect.id, username, expandTikTokEmojiCodes(comment), "live", effect.emoji);
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.connect(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Connection timed out")), 20000); }),
    ]);
    if (state.client === client) {
      state.connection = { status: "connected", message: `Listening for emoji comments on @${state.settings.username}.` };
      logger.info("TikTok LIVE chat transport connected");
    } else {
      client.disconnect();
    }
  } catch (error) {
    if (state.client === client) {
      stopLive(state);
      state.connection = { status: "error", message: connectionMessage(error) };
    }
    logger.warn({ kind: error instanceof Error ? error.name : "Unknown" }, "TikTok LIVE connection attempt failed");
  } finally {
    if (timer) clearTimeout(timer);
  }
  return state.connection;
}

export function testLiveEffect(state: LiveState, effectId: string, emoji?: string) {
  if (effectId === "emoji") {
    const candidate = extractEmojis(emoji ?? "")[0];
    if (!candidate) return undefined;
    return addEvent(state, "emoji", "Test viewer", candidate, "test", candidate);
  }
  const effect = effects.find((e) => e.id === effectId);
  if (!effect) return undefined;
  return addEvent(state, effect.id, "Test viewer", effect.emoji, "test", effect.emoji);
}

// Active stages poll regularly. Abandoned sessions must not leave network listeners running.
setInterval(() => {
  const now = Date.now();
  for (const [id, state] of states) {
    if (now - state.lastSeen > 20 * 60 * 1000) {
      stopLive(state);
      states.delete(id);
    }
  }
}, 60000).unref();
