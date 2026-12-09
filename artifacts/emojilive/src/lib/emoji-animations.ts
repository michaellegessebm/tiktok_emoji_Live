const animatEmojisSlugs: Record<string, string> = {
  rose: "rose",
  heart: "red-heart",
  fire: "fire",
  party: "party-popper",
  clap: "clap",
  laugh: "laughing",
  kiss: "kissing",
  "heart-eyes": "heart-eyes",
  balloon: "balloon",
};

export function getAnimatedEmojiUrl(effectId: string) {
  const slug = animatEmojisSlugs[effectId];
  return slug ? `https://animatemojis.com/emojis/webp/${slug}.webp` : undefined;
}
