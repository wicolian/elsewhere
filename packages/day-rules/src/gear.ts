import type { Day, Thing } from "./types.ts";

// The clippers broke, and the groom is at eleven. Nobody sends him home: you borrow a pair. That is a way out for whatever
// somebody else has one of too. Nobody lends you a passport, or the internet.

const GEAR =
  /\b(?:(?:laptop|phone) charger|charger|laptop|computer|tablet|phone|clippers|scissors|hair ?dryer|camera|tripod|printer|projector|guitar|violin|cello|keyboard|drum kit|amp(?:lifier)?|microphone|mic|speakers?|sewing machine|drill|saw|sander|ladder|lawn ?mower|mower|hoover|vacuum cleaner|mixer|blender|oven|cooker|hob|stove|uniform|suitcase|buggy|pram)\b/i;
const IS_BROKEN =
  /\b(?:died|dead|broken?|broke|gone|stolen|smashed|cracked|lost|packed (?:in|up)|given up|won['’]?t|not working|stopped working|on the blink|kaput)\b/i;
const COOKS = /^(?:oven|cooker|hob|stove)$/i,
  IS_MANY = /(?:s|scissors)$/i;

/** What is missing, in one word, when it is a thing that somebody could lend you. */
export function missing({ stuck, state }: Pick<Thing, "stuck" | "state">): string | null {
  if (stuck === null || state !== "on" || !IS_BROKEN.test(stuck)) return null;
  return GEAR.exec(stuck.split(/,? so /)[0]!)?.[0].toLowerCase() ?? null;
}
/** You "borrow a laptop", Sam "borrows clippers", and "uses a neighbour's oven". */
export function borrowing(what: string, isYou: boolean): string {
  const s = isYou ? "" : "s";
  if (COOKS.test(what)) return `use${s} a neighbour's ${what}`;
  if (IS_MANY.test(what)) return `borrow${s} ${what}`;
  return `borrow${s} ${/^[aeiou]/i.test(what) ? "an" : "a"} ${what}`;
}
/** The laptop that died is no help at eight either. */
export const isDead = ({ stuck }: Thing) =>
  stuck !== null &&
  /\b(?:laptop|computer|phone|screen|internet|wi-?fi|broadband|oven|cooker|stove|hob)\b.*\b(?:died|dead|down|broken?|gone|stolen|smashed|won['\u2019]t)\b/i.test(
    stuck,
  );
/** With a borrowed one everything goes on as it was. At another hour as well, when the old one is no help then either. */
export const isBorrowed = (was: Thing, now: Thing): boolean =>
  missing(was) !== null &&
  now.stuck === null &&
  now.state === "on" &&
  (now.start === was.start || isDead(was)) &&
  now.where === was.where &&
  now.doer === was.doer;
/** Once you have it, you have it for all of the day. */
export const withBorrowed = (day: Day, { stuck }: Thing): Day => ({
  ...day,
  things: day.things.map((t) => (t.stuck === stuck && missing(t) ? { ...t, stuck: null } : t)),
});
