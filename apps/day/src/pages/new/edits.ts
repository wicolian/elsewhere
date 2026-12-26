// A tap changes the words, and nothing else. So what the box says is what everybody reads, here and on the server.

/** Where a thing stands in the text, and whether its length is only our guess. */
export type Length = { from: number; to: number; guessed: boolean };
export const LENGTHS = [
  { says: "15 min", minutes: 15 },
  { says: "30 min", minutes: 30 },
  { says: "1 hour", minutes: 60 },
  { says: "2 hours", minutes: 120 },
] as const;
const PICKED = new RegExp(`\\s+for (?:${LENGTHS.map(({ says }) => says).join("|")})\\s*$`);

/** They tapped a length here before, so they can tap another. */
export const isPicked = (words: string) => PICKED.test(words);

/** "Pitch at 2:30" becomes "Pitch at 2:30 for 1 hour". */
export function withLength(text: string, { from, to }: Length, says: string): string {
  const words = text.slice(from, to).replace(PICKED, "").trimEnd();
  return `${text.slice(0, from)}${words} for ${says}${text.slice(to)}`;
}

/** The text without these words, and without the "and" or the comma that held them. */
export function without(text: string, { from, to }: { from: number; to: number }): string {
  const before = text.slice(0, from).replace(/(?:[\s,;]|\b(?:and|but|so|also|plus|because)\s*$)+$/i, "");
  let after = text.slice(to);
  if (!before || /[.!?\n]$/.test(before)) after = after.replace(/^[\s,;.!?]*(?:(?:and|but|so)\s+)?/i, "");
  return before && after && !/^[\s,;.!?]/.test(after) ? `${before} ${after}` : before + after;
}
