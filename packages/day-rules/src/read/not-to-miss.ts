import type { Day, Shock, Thing } from "../types.ts";
import { remarked, remarksIn } from "./remarks.ts";
import type { Remark } from "./remarks.ts";
import { flat } from "./text.ts";

/** Words of a title that say nothing about which thing it is. */
const SMALL = /^(?:the|a|an|my|our|your|with|at|in|on|of|for|to|and|up|from)$/;
const wordsOf = (text: string) =>
  flat(text)
    .split(/[^\p{L}\d]+/u)
    .filter((word) => word && !SMALL.test(word));

/**
 * "My dentist moved it to 1 pm and I can't miss it": said of the news, so it is about the thing in the news. Null when nobody
 * can tell which one it is. `thing` is null when it is about hours that nobody can change anyway.
 */
export function meantBy(
  day: Day,
  shock: Shock | null,
  text: string,
  { from }: Remark,
): { thing: string | null } | null {
  // What they said last before it: this sentence, or the one before when the remark is a sentence of its own.
  const said = wordsOf(
    text
      .slice(0, from)
      .split(/[.!?;\n](?=\s|$)/)
      .filter((one) => /[\p{L}\d]/u.test(one))
      .at(-1) ?? "",
  );
  const last = (things: readonly Thing[]) =>
    things
      .map((one) => ({ one, at: Math.max(...wordsOf(one.title).map((word) => said.lastIndexOf(word))) }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => b.at - a.at)[0]?.one;
  // A day that has taken the news in already has what it brought.
  const had = new Set(day.things.map(({ key }) => key)),
    added = (shock?.add ?? []).filter(({ key }) => !had.has(key)),
    all = [...day.things, ...added].filter(({ state }) => state === "on");
  const inNews = new Set([...(shock?.move ?? []), ...(shock?.stuck ?? [])].map(({ thing }) => thing));
  for (const one of shock?.add ?? []) inNews.add(one.key);
  const fresh = all.filter(({ key }) => inNews.has(key));
  const thing = last(fresh) ?? last(all) ?? (fresh.length === 1 ? fresh[0] : undefined);
  if (thing) return { thing: thing.key };
  return shock?.blocks.length && !fresh.length ? { thing: null } : null;
}

/** The day after the news, with what they said about the thing in it. What nobody can get to any more keeps its hour open. */
export function heeded(after: Day, shock: Shock | null, text: string): Day {
  let { things } = after;
  for (const remark of remarksIn(text)) {
    if (remark.means === "matters") continue;
    const about = meantBy(after, shock, text, remark)?.thing;
    things = things.map((one) => {
      if (one.key !== about || one.state !== "on") return one;
      const now = remarked(one, remark.means);
      const isOpen = (firm: string) =>
        !one.firm.some((had) => had === firm) &&
        ((firm === "time" && one.stuck !== null) || (firm === "who" && one.doer !== "you"));
      return { ...now, firm: now.firm.filter((firm) => !isOpen(firm)) };
    });
  }
  return things === after.things ? after : { ...after, things };
}
