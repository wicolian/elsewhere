import { isPartOf, needsNoWay, ownerOf, staysWith } from "../favours.ts";
import { news } from "../news.ts";
import type { News } from "../news.ts";
import { cameFrom, originOf } from "../parts.ts";
import { isAhead, problems, troubles } from "../problems.ts";
import type { Day, Firm, Thing, Wish } from "../types.ts";
import { agree, clock, doesThing, nameThing, upper, whoIn } from "../words.ts";
import { possible } from "./possible.ts";
import { needsDriving, wished } from "./wished.ts";

/**
 * A wish that a day does not keep, and what it does instead. `never`: no plan can keep it, on this day or next to the
 * other wishes.
 */
export type Unkept = { wish: string; says: string; never: boolean };

/** Which of their wishes a day does not keep. `before` is the day as they told it, and the same object as long as it is that day. */
export function unkept(before: Day, after: Day): Unkept[] {
  return (before.wishes ?? []).flatMap((wish) => {
    const why = whyNot(before, after, wish);
    if (!why) return [];
    const { wishes, lost, rivals } = possible(before),
      can = wishes.find(({ key }) => key === wish.key);
    // A wish that can only come true in part is as true as it gets when that part is.
    const never =
      !can || lost.has(originOf(why.thing.key)) || (can !== wish && whyNot(before, after, can) === null);
    return [
      { wish: wish.key, says: `${upper(why.says)}.${never ? whyNever(rivals.has(wish.key)) : ""}`, never },
    ];
  });
}

const whyNever = (hasRivals: boolean) =>
  hasRivals ? " Not all of your wishes go together." : " No plan can change that.";

/** Whether there is anything to plan: the day does not work, or it is not what they asked for and could be. */
export const needsPlan = (day: Day): boolean =>
  problems(day).length > 0 || unkept(day, day).some(({ never }) => !never);

type Why = { thing: Thing; says: string };
function whyNot(before: Day, after: Day, wish: Wish): Why | null {
  switch (wish.kind) {
    case "wait":
      return null;
    case "spare":
      return asksThem(before, after, wish);
    case "keep":
      return changesIt(before, after, wish);
    case "drive": {
      const thing = after.things.find((one) => needsDriving(after, one));
      return thing ? { thing, says: `you still have to get to ${nameThing(thing)} on your own` } : null;
    }
    case "home":
    case "free": {
      const thing = troubles(wished(after, [wish])).find(({ block }) => block?.key === wish.key)?.things[0];
      if (!thing) return null;
      const name = nameThing(thing);
      if (wish.kind === "free")
        return { thing, says: `${name} ${agree(thing, "is")} still at ${clock(thing.start)}` };
      const late = thing.end > wish.from ? "" : `, too late to be home by ${clock(wish.from)}`;
      return {
        thing,
        says: late
          ? `${name} ${agree(thing, "ends")} at ${clock(thing.end)}${late}`
          : `you are out for ${name} until ${clock(thing.end)}`,
      };
    }
  }
}

/** Something that is not their own, or a lift. What an earlier plan asked of them is not their own either. */
function asksThem(before: Day, after: Day, { who, asIs }: Extract<Wish, { kind: "spare" }>): Why | null {
  const wishes = before.wishes ?? [];
  for (const thing of after.things) {
    if (thing.state !== "on" || !isAhead(after, thing)) continue;
    const was = cameFrom(before, thing);
    if (was && staysWith(was, wishes)) continue;
    const isTheirs = was && (ownerOf(was) === who || (asIs && was.doer === who));
    if (thing.doer === who && !isTheirs) return { thing, says: doesThing(after, thing) };
    if (thing.ride === who && !(asIs && was?.ride === who) && !needsNoWay(thing))
      return { thing, says: `${whoIn(before, who)} drives you to ${nameThing(thing)}` };
  }
  // Another time, place or day for what they are part of is a question too.
  const asked = news(before, after).find(
    (one) => one.who === who && ABOUT_THEIRS.has(one.kind) && isPartOf(before, one.was ?? one.now, who),
  );
  return asked
    ? { thing: asked.now, says: `${whoIn(before, who)} gets asked about ${nameThing(asked.now)}` }
    : null;
}
const ABOUT_THEIRS: ReadonlySet<News["kind"]> = new Set(["move", "later", "back"]);

function changesIt(before: Day, after: Day, wish: Extract<Wish, { kind: "keep" }>): Why | null {
  const was = before.things.find(({ key }) => key === wish.thing);
  // It is over, or it was off the day before they said so.
  if (!was || !isAhead(before, was)) return null;
  const name = nameThing(was),
    on = after.things.filter((one) => one.state === "on" && cameFrom(before, one) === was);
  const holds = (what: Firm) => wish.what.includes(what);
  const says = (text: string) => ({ thing: was, says: text });
  if (!on.length) return holds("today") ? says(`${name} ${agree(was, "does")} not happen`) : null;
  const other = on.find(({ doer }) => doer !== was.doer);
  if (other && holds("who")) return says(`${doesThing(after, other)} now`);
  const away = on.find(({ where }) => where !== was.where);
  if (away && holds("place"))
    return says(`${name} ${agree(was, "is")} ${away.place === "online" ? "online" : "at home"} now`);
  if (!holds("time")) return null;
  const start = Math.min(...on.map((one) => one.start)),
    end = Math.max(...on.map((one) => one.end));
  if (start !== was.start) return says(`${name} ${agree(was, "is")} at ${clock(start)} now`);
  return end < was.end ? says(`${name} ${agree(was, "ends")} at ${clock(end)} now`) : null;
}
