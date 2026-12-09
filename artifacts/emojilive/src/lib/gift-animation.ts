export const HEART_GIFT_VIDEO_SECONDS = 10.2;
export const SMILING_FACE_WITH_HEARTS_VIDEO_SECONDS = 10.1;
const normalizeEmoji = (emoji: string) => emoji.normalize("NFC").replace(/\uFE0F/g, "");

const heartEmojiPattern = /❤️|❤|💖|💕|💗|💓|💞|💘|💝|💟|🩷|😍/u;

type GiftEffect = { id: string; name: string; emoji: string };
type GiftVideoAnimation = { id: string; src: string; label: string; duration: number };

export function isHeartGiftEffect(effect: GiftEffect) {
  return /heart/i.test(`${effect.id} ${effect.name}`) || heartEmojiPattern.test(effect.emoji);
}

const giftVideos: Array<{
  ids: string[];
  emojis: string[];
  animation: GiftVideoAnimation;
}> = [
  { ids: ["rose"], emojis: ["🌹"], animation: { id: "rose", src: "gifts/rose-shower.webm", label: "Rose shower", duration: 9.9 } },
  { ids: ["money"], emojis: ["💸"], animation: { id: "money", src: "gifts/money-rain.webm", label: "Money rain", duration: 10 } },
  { ids: ["blowing-kiss"], emojis: ["😘"], animation: { id: "blowing-kiss", src: "gifts/blowing-kiss.webm", label: "Blowing kiss", duration: 10 } },
  { ids: ["gift-heart"], emojis: ["💝"], animation: { id: "gift-heart", src: "gifts/gift-heart.webm", label: "Gift heart", duration: 10 } },
  { ids: ["lion"], emojis: ["🦁"], animation: { id: "lion", src: "gifts/king-lion.webm", label: "King lion", duration: 7.6 } },
  { ids: ["heart-on-fire"], emojis: ["❤️‍🔥"], animation: { id: "heart-on-fire", src: "gifts/heart-on-fire.webm", label: "Heart on fire", duration: 10.1 } },
  { ids: ["smiling-face-with-hearts"], emojis: ["🥰"], animation: { id: "smiling-face-with-hearts", src: "gifts/smiling-face-with-hearts.webm", label: "Smiling face with hearts", duration: SMILING_FACE_WITH_HEARTS_VIDEO_SECONDS } },
];

export function getGiftVideoAnimation(effect: GiftEffect): GiftVideoAnimation | undefined {
  const emoji = normalizeEmoji(effect.emoji);
  const video = giftVideos.find((entry) =>
    entry.ids.includes(effect.id) || entry.emojis.some((candidate) => normalizeEmoji(candidate) === emoji),
  );
  if (video) return video.animation;

  if (isHeartGiftEffect(effect)) {
    return {
      id: "heart",
      src: "gifts/love-gift.webm",
      label: "Heart gift",
      duration: HEART_GIFT_VIDEO_SECONDS,
    };
  }

  return undefined;
}
