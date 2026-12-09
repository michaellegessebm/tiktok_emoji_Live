import { expandTikTokEmojiCodes } from "./tiktok-emojis";

export const effects = [
  { id: "rose", name: "Rose Shower", emoji: "🌹", description: "A shower of roses for a little appreciation.", category: "Love", color: "#fb7185" },
  { id: "heart", name: "Floating Hearts", emoji: "❤️", description: "Fill your stream with a burst of love.", category: "Love", color: "#f472b6" },
  { id: "fire", name: "Fire Burst", emoji: "🔥", description: "Turn up the energy with rising flames.", category: "Energy", color: "#fb923c" },
  { id: "star", name: "Starry Night", emoji: "⭐", description: "Make your viewers the stars of the show.", category: "Celebration", color: "#facc15" },
  { id: "party", name: "Confetti Party", emoji: "🎉", description: "A colorful celebration for every big moment.", category: "Celebration", color: "#a78bfa" },
  { id: "clap", name: "Standing Ovation", emoji: "👏", description: "Make the whole stage clap along.", category: "Celebration", color: "#fbbf24" },
  { id: "rocket", name: "Lift Off", emoji: "🚀", description: "Launch a rocket across your LIVE.", category: "Energy", color: "#38bdf8" },
  { id: "diamond", name: "Diamond Sparkle", emoji: "💎", description: "A sparkling effect. Not a real TikTok gift.", category: "Love", color: "#2dd4bf" },
  { id: "laugh", name: "Laugh Attack", emoji: "😂", description: "A joyful shake and a burst of laughter.", category: "Celebration", color: "#facc15" },
  { id: "kiss", name: "Kiss Parade", emoji: "💋", description: "Kiss marks and little hearts fly across the stage.", category: "Love", color: "#fb7185" },
  { id: "blowing-kiss", name: "Blowing Kiss", emoji: "😘", description: "A smiling face blows a kiss across the Stage.", category: "Love", color: "#fb7185" },
  { id: "gift-heart", name: "Gift Heart", emoji: "💝", description: "A jeweled heart shines across the Stage.", category: "Love", color: "#f472b6" },
  { id: "heart-eyes", name: "Heart Eyes", emoji: "😍", description: "A sweet rush of hearts for someone special.", category: "Love", color: "#f472b6" },
  { id: "smiling-face-with-hearts", name: "Smiling Face with Hearts", emoji: "🥰", description: "A smiling face surrounded by floating hearts.", category: "Love", color: "#fb7185" },
  { id: "hug", name: "Warm Hugs", emoji: "🫂", description: "Soft, warm hugs float up the screen.", category: "Love", color: "#fb923c" },
  { id: "lion", name: "King Lion", emoji: "🦁", description: "A crowned lion makes a royal entrance.", category: "Celebration", color: "#facc15" },
  { id: "heart-on-fire", name: "Heart on Fire", emoji: "❤️‍🔥", description: "A flaming heart bursts into the LIVE.", category: "Love", color: "#fb7185" },
  { id: "thumbsup", name: "Thumbs Up", emoji: "👍", description: "A big thumbs-up for the whole LIVE.", category: "Celebration", color: "#38bdf8" },
  { id: "wave", name: "Hello Wave", emoji: "👋", description: "Waving hands greet your viewers.", category: "Celebration", color: "#fbbf24" },
  { id: "prayer", name: "Good Vibes", emoji: "🙏", description: "A glowing wish and a shower of good vibes.", category: "Love", color: "#a78bfa" },
  { id: "eyes", name: "Eyes on You", emoji: "👀", description: "A playful pair of eyes pops into the LIVE.", category: "Celebration", color: "#38bdf8" },
  { id: "money", name: "Money Rain", emoji: "💸", description: "Flying cash drifts down the stage.", category: "Energy", color: "#4ade80" },
  { id: "crown", name: "Royal Entrance", emoji: "👑", description: "A crown spins into the spotlight.", category: "Celebration", color: "#facc15" },
  { id: "sparkles", name: "Magic Sparkles", emoji: "✨", description: "Twinkling sparkles fill the stage.", category: "Celebration", color: "#e879f9" },
  { id: "balloon", name: "Balloon Party", emoji: "🎈", description: "Colorful balloons float up to celebrate.", category: "Celebration", color: "#fb7185" },
  { id: "music", name: "Music Notes", emoji: "🎵", description: "Music notes dance across the screen.", category: "Energy", color: "#38bdf8" },
  { id: "dance", name: "Dance Floor", emoji: "💃", description: "Dancers spin and party across the stage.", category: "Energy", color: "#e879f9" },
  { id: "cool", name: "Cool Entrance", emoji: "😎", description: "Sunglasses slide into a cool entrance.", category: "Celebration", color: "#2dd4bf" },
  { id: "tears", name: "Tears of Joy", emoji: "😭", description: "Happy tears bounce through the LIVE.", category: "Love", color: "#38bdf8" },
  { id: "strong", name: "Power Up", emoji: "💪", description: "A strong arm flexes into the spotlight.", category: "Energy", color: "#fb923c" },
  { id: "peace", name: "Peace & Love", emoji: "✌️", description: "Peace signs and hearts spread good vibes.", category: "Love", color: "#4ade80" },
  { id: "zany", name: "Silly Spin", emoji: "🤪", description: "A goofy face spins into the fun.", category: "Celebration", color: "#facc15" },
] as const;

export type EffectId = (typeof effects)[number]["id"];

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const emojiPattern = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u;
const normalizeEmoji = (value: string) => value.normalize("NFC").replace(/\uFE0F/g, "");

export function extractEmojis(comment: string): string[] {
  // Graphemes keep joined families, flags, and skin-tone sequences intact.
  return [...segmenter.segment(expandTikTokEmojiCodes(comment.slice(0, 1000)))]
    .map(({ segment }) => segment)
    .filter((segment) => emojiPattern.test(segment))
    .slice(0, 10);
}

export function matchEffect(comment: string, enabled: string[], otherEmojisEnabled = false) {
  const expanded = expandTikTokEmojiCodes(comment.slice(0, 1000));
  const normalized = normalizeEmoji(expanded);
  const known = effects.find((effect) => enabled.includes(effect.id) && normalized.includes(normalizeEmoji(effect.emoji)));
  if (known) return known;
  if (!otherEmojisEnabled) return undefined;
  const emoji = extractEmojis(expanded).find((candidate) =>
    !effects.some((effect) => normalizeEmoji(candidate).includes(normalizeEmoji(effect.emoji))),
  );
  if (!emoji) return undefined;
  return { id: "emoji", name: "Emoji Burst", emoji, description: "A viewer emoji comes to life.", category: "Celebration" as const, color: "#a78bfa" };
}
