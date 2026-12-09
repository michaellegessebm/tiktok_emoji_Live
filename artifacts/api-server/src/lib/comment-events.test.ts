import { test } from "node:test";
import assert from "node:assert/strict";
import { extractEmojis, matchEffect, effects } from "./effects";
import { processComment, type ChatTracker } from "./comment-events";
import { expandTikTokEmojiCodes, tiktokEmojiCodes } from "./tiktok-emojis";

const tracker = (): ChatTracker => ({
  chatCount: 0, lastEffect: 0, seenMessages: new Set(),
  settings: { enabledEffectIds: effects.map((effect) => effect.id), otherEmojisEnabled: true, cooldown: 1 },
});

test("all featured emoji comments match", () => {
  for (const effect of effects) assert.equal(matchEffect("hello " + effect.emoji, [effect.id], true)?.id, effect.id);
});
test("other emoji preserve skin tones, flags, keycaps and joined sequences", () => {
  for (const emoji of ["🫠", "🫶🏾", "🇪🇹", "1️⃣", "👨‍👩‍👧‍👦"]) {
    assert.equal(extractEmojis("hi " + emoji)[0], emoji);
    assert.equal(matchEffect(emoji, [], true)?.emoji, emoji);
  }
  assert.equal(extractEmojis("👍🏾")[0], "👍🏾");
  assert.equal(matchEffect("👍🏾", ["thumbsup"], true)?.id, "thumbsup");
});
test("plain text and numbers do not become emoji effects", () => {
  assert.deepEqual(extractEmojis("hello 12345"), []);
  assert.equal(matchEffect("hello 12345", [], true), undefined);
});
test("featured disabled emojis stay disabled and generic emojis honor their switch", () => {
  assert.equal(matchEffect("🌹", [], true), undefined);
  assert.equal(matchEffect("😂", [], false), undefined);
});
test("missing protobuf message IDs do not suppress subsequent viewer comments", () => {
  const state = tracker();
  assert.equal(processComment(state, "hello", "0", 10000), undefined);
  assert.equal(processComment(state, "🔥", "0", 12000)?.id, "fire");
  assert.equal(processComment(state, "😂", "0", 14000)?.emoji, "😂");
  assert.equal(state.chatCount, 3);
});
test("real duplicate IDs are ignored while cooldown still counts received chat", () => {
  const state = tracker();
  assert.equal(processComment(state, "🌹", "123", 10000)?.id, "rose");
  assert.equal(processComment(state, "🌹", "123", 12000), undefined);
  assert.equal(processComment(state, "🌹", "124", 10500), undefined);
  assert.equal(state.chatCount, 2);
});

test("observed TikTok LIVE heart and congrat codes trigger the featured effects", () => {
  const state = tracker();
  assert.equal(processComment(state, "[heart]", "live-heart", 10000)?.id, "heart");
  assert.equal(processComment(state, "[congrat]", "live-congrat", 12000)?.id, "party");
  assert.equal(state.chatCount, 2);
});

test("TikTok emoji codes are case-insensitive and work within mixed chat", () => {
  assert.equal(matchEffect("hello [Heart][heart]", ["heart"], false)?.id, "heart");
  assert.equal(matchEffect("[congrat] well done! 🌹", ["party"], false)?.id, "party");
  assert.deepEqual(extractEmojis("[smile] [laughwithtears]"), ["😊", "😂"]);
  assert.equal(expandTikTokEmojiCodes("[face with rolling eyes]"), "🙄");
});

test("every supported TikTok code expands to a recognized emoji", () => {
  for (const [name, emoji] of Object.entries(tiktokEmojiCodes)) {
    assert.equal(expandTikTokEmojiCodes(`[${name}]`), emoji, name);
    assert.deepEqual(extractEmojis(`[${name}]`), [emoji], name);
  }
});

test("TikTok codes honor the same effect switches as keyboard emoji", () => {
  assert.equal(matchEffect("[heart]", [], true), undefined);
  assert.equal(matchEffect("[congrat]", [], true), undefined);
  assert.equal(matchEffect("[smile]", [], false), undefined);
  assert.equal(matchEffect("[smile]", [], true)?.emoji, "😊");
});

test("unknown bracket text stays unchanged and never creates a fake reaction", () => {
  for (const text of ["[unknownreaction]", "[constructor]", "[toString]", "[__proto__]", "[hello world]"]) {
    assert.equal(expandTikTokEmojiCodes(text), text);
    assert.equal(matchEffect(text, [], true), undefined);
  }
});
