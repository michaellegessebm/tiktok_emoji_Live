import { matchEffect } from "./effects";

export type ChatTracker = {
  chatCount: number;
  lastEffect: number;
  seenMessages: Set<string>;
  settings: { enabledEffectIds: string[]; otherEmojisEnabled: boolean; cooldown: number };
};

export function processComment(
  state: ChatTracker,
  comment: string,
  rawMessageId?: string,
  now = Date.now(),
) {
  // Protobuf supplies "0" for an absent ID. It is not a shared real message ID:
  // deduplicating it would drop every subsequent comment in such a stream.
  const messageId = rawMessageId && rawMessageId !== "0" ? rawMessageId : undefined;
  if (messageId && state.seenMessages.has(messageId)) return undefined;
  if (messageId) {
    state.seenMessages.add(messageId);
    if (state.seenMessages.size > 300) state.seenMessages.delete(state.seenMessages.values().next().value!);
  }
  state.chatCount++;
  const effect = matchEffect(comment, state.settings.enabledEffectIds, state.settings.otherEmojisEnabled);
  if (!effect || now - state.lastEffect < state.settings.cooldown * 1000) return undefined;
  state.lastEffect = now;
  return effect;
}
