// What you say to our Dad in your own words, and what he does about it. A model speaks for him. What it wants to do goes through
// here, and here are the rules: he moves only what he shares with you, only in the copy, and never into something of his own
// unless he gives that up for you. He knows what Dad knows: nothing in here ever tells him what Mia has alone.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { env, internalMutation, query } from "../_generated/server";
import { refuse } from "../access";
import { atMostForAll, DAD_HEARS, limiter, SPEND_PER_TALK } from "../limits";
import { enter, find, givenUp, isPrivate, movedIn, pictureOf, seat, thingsIn } from "./door";
import type { Thing } from "./door";
import { at, dayOf, hourOf, isHour, meet } from "./fit";
import { begin, ownIf, takeBack as letGo } from "./ifs";
import { judge } from "./judge";
import type { Line } from "./lines";
import {
  asksForHerOwn,
  asksWhatHeIs,
  callsItOff,
  denies,
  itIsYours,
  somethingElse,
  wantsItOff,
  whatHeIs,
} from "./sense";

const DRAG = "Drag it to where you want it.";
/** How much of the talk he remembers. */
const REMEMBERS = 8;

/** Whether he can listen at all. */
export const on = query({ args: {}, returns: v.boolean(), handler: async () => !!env.AGENT_MODEL });

const isHis = ({ who }: Pick<Thing, "who">) => who.includes("dad");
const day = v.union(v.literal("saturday"), v.literal("sunday"));

/** You have said something to him. He gets his own weekend to look at, as it is and as your what if would have it. */
// elsewhere-ignore: what people say is never part of a what if
export const listen = internalMutation({
  args: { ...seat, text: v.string() },
  handler: async (ctx, { seat, text: given }) => {
    const { weekend, me } = await enter(ctx, seat);
    if (me !== "mia" || weekend.dad !== "played") refuse("Somebody holds Dad’s phone. Talk to them.");
    const text = given.trim();
    if (!text) refuse("Say something first.");
    if (text.length > DAD_HEARS) refuse("That was long. Say it to him in one sentence.");
    await atMostForAll(ctx, "talk", weekend._id, {
      visitor: "That is a lot of talking for one hour.",
      all: "Dad has talked enough for today.",
      instead: DRAG,
    });
    const { ok } = await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_TALK });
    if (!ok) refuse(`Dad has talked enough for today. ${DRAG}`);
    const before = weekend.chat ?? [];
    await ctx.db.patch("weekends", weekend._id, { chat: heard(before, "mia", text) });
    const one = await ownIf(ctx, { weekend, me });
    const real = await thingsIn(ctx, weekend._id);
    const told = (things: Thing[]) =>
      things.filter(isHis).map((thing) => ({
        ...{ name: thing.name, day: dayOf(thing.at) ? "Sunday" : "Saturday", hour: hourOf(thing.at) },
        ...{ hours: thing.minutes / 60, isAlone: isPrivate(thing), off: thing.off },
      }));
    const things = one ? await thingsIn(ctx, weekend._id, one.world) : null;
    const moved = things ? movedIn(real, things).map(({ thing }) => thing) : [];
    const gaveUp = things ? givenUp(one ?? null, things, moved) : [];
    return {
      ...{ weekend: weekend._id, text, before },
      stuck:
        things &&
        stuckIn(
          things.filter((thing) => !gaveUp.includes(thing)),
          moved,
        ),
      ready: readyFor(text, before, real),
      now: told(real),
      idea: things && told(things),
    };
  },
});

/** Two things are too important to leave to a model: what he is, and whose it is to move. She said the name of it herself. */
function readyFor(text: string, before: NonNullable<Doc<"weekends">["chat"]>, real: Thing[]): string | null {
  if (asksWhatHeIs(text))
    return whatHeIs(before.some(({ by, says }) => by === "dad" && says === whatHeIs(false)));
  const own = asksForHerOwn(
    text,
    real.filter((one) => isPrivate(one) && !isHis(one)).map(({ name }) => name),
  );
  return own && itIsYours(own);
}

const heard = (before: NonNullable<Doc<"weekends">["chat"]>, by: "mia" | "dad", says: string) =>
  [...before, { by, says }].slice(-REMEMBERS);

const why: Partial<Record<Line, string>> = {
  choir:
    "your choir is then. Offer another hour, or give up choir for once if they gave you a really good reason",
  again:
    "your choir is then. Offer another hour, or give up choir for once if they gave you a really good reason",
  football: "you play football then",
  swim: "you are in the pool then",
  early: "nobody has dinner before noon",
  late: "that late you are asleep",
  clash: "you have something else then",
};

/** He answers, and does what he says, both in one step. When he can't do it he hears why, and nothing was said. */
// elsewhere-ignore: the thing itself is moved by `things.put`
export const answer = internalMutation({
  args: {
    weekend: v.id("weekends"),
    says: v.string(),
    puts: v.array(v.object({ name: v.string(), day, hour: v.number(), skipChoirFor: v.string() })),
    /** He was sent back once already. */
    isAgain: v.boolean(),
  },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { weekend: id, says, puts, isAgain }) => {
    const weekend = await ctx.db.get("weekends", id);
    if (weekend?.dad !== "played") return null;
    const asked = weekend.chat?.at(-1)?.says ?? "";
    if (denies(says))
      return "You are a toy with an AI in it, and you never say that you are not. Say so with a smile, or do not speak of it.";
    if (callsItOff(says))
      return "Nothing comes off your weekend here, so never say that it is off. Be sorry about it, and ask which day suits her better. Move nothing.";
    // He may move what she named, whoever brought it: "Move Jo’s cake to Saturday".
    const isNamed = puts.every(({ name }) => asked.toLowerCase().includes(name.toLowerCase()));
    const other = isNamed ? null : somethingElse(asked);
    if (other)
      return `Mia asked about ${JSON.stringify(other)}, and that is not in your weekend. It is hers to move. Say so kindly, and move nothing.`;
    const lie = isAgain ? null : untrue(says, puts, asked);
    if (lie) return lie;
    const reason = puts.find(({ skipChoirFor }) => skipChoirFor.trim())?.skipChoirFor;
    if (reason && !isFromMia(reason, weekend.chat ?? []))
      return "Mia gave you no reason to miss choir. Say that it is your choir then, and offer another hour.";
    const problem = puts.length ? await move(ctx, weekend, puts) : null;
    if (problem) return problem;
    if (!puts.length) await takeBack(ctx, weekend, asked, says);
    await ctx.db.patch("weekends", id, {
      chat: heard(weekend.chat ?? [], "dad", says),
      // Now it is out.
      refused: Math.max(weekend.refused, /\bchoir\b/i.test(says) ? 1 : 0),
      said: { line: puts.length ? "works" : "hello", n: (weekend.said?.n ?? 0) + 1, words: says },
    });
    return null;
  },
});

type Put = { name: string; day: "saturday" | "sunday"; hour: number; skipChoirFor: string };
/** Words that ask without giving a reason. */
const ASKING = new Set(
  (
    "a an and are at be can could dad dinner do eat eight evening five for go have how i if in is it just let make " +
    "me maybe miss move my nine no of ok okay on once one only our pm please seven shall six skip so sunday that the " +
    "then there this time to tonight us want we what why will with would yes you your choir about give up instead " +
    "saturday but really not don’t can’t s t m re ve ll d"
  ).split(" "),
);
/** He gives up choir only for something Mia said, and not for the asking alone. The rest is up to his heart. */
function isFromMia(reason: string, chat: NonNullable<Doc<"weekends">["chat"]>): boolean {
  const words = (text: string) => text.toLowerCase().match(/[\p{L}’]+|\d+/gu) ?? [];
  const hers = new Set(chat.flatMap(({ by, says }) => (by === "mia" ? words(says) : [])));
  return words(reason).some((word) => !ASKING.has(word) && !/^\d+$/.test(word) && hers.has(word));
}
const HOURS = "twelve one two three four five six seven eight nine ten eleven".split(" ");
/** The board knows whole hours. "Eight thirty" would stand there as eight. */
const HALF = new RegExp(
  `\\bhalf past\\b|\\b(?:${HOURS.join("|")})[ -](?:thirty|fifteen|forty[ -]five)\\b|\\b\\d{1,2}[:.](?:15|30|45)\\b`,
  "i",
);
/** "Dinner after my choir", and choir is what he has just given up for it. */
const AFTER_CHOIR = /\b(?:after|once|when)\b[^.!?]{0,12}\b(?:choir|singing)\b/i;
/** He says what he does and does what he says. Not for the last word on it, only so that he looks twice. */
function untrue(says: string, puts: Put[], asked: string): string | null {
  const has = (text: string, word: string) => new RegExp(`\\b${word}\\b`, "i").test(text);
  if (!puts.length)
    return /\b(I(’ve| have) (moved|shifted|put)|I’ll (move|shift|put))\b/i.test(says)
      ? "You say that you move something, and moves is empty. Do it, or say something else."
      : null;
  if (HALF.test(says))
    return "Hours are whole here, and there is no half past. Name whole hours only, and move it to the hour you name.";
  if (puts.some(({ skipChoirFor }) => skipChoirFor.trim()) && AFTER_CHOIR.test(says))
    return "You give up choir and speak of what comes after it. You sing until late, and dinner after that puts you to sleep. Keep choir and offer dinner at five, before it. Or give it up, and do not say that it happens.";
  for (const { name, hour } of puts)
    if (
      ![HOURS[hour % 12]!, `${hour % 12 || 12}`, ...(hour === 12 ? ["noon"] : [])].some((one) =>
        has(says, one),
      )
    )
      return `You moved ${name} to ${HOURS[hour % 12]} and did not say so. Say the hour you move it to.`;
  // "Lunch at one", and dinner goes to noon.
  for (const { name, hour } of puts) {
    const called = /dinner/i.test(name) ? "dinner|lunch|supper" : name.replace(/[^\p{L} ]/gu, "");
    const hours = [
      ...says.matchAll(
        new RegExp(
          `\\b(?:${called})(?:’s| is)?,? (?:then,? )?at (\\d{1,2}|noon|${HOURS.join("|")})\\b`,
          "gi",
        ),
      ),
    ].map(([, said]) => said!.toLowerCase());
    const its = [HOURS[hour % 12]!, `${hour % 12 || 12}`, ...(hour === 12 ? ["noon"] : [])];
    if (hours.length && !hours.some((said) => its.includes(said)))
      return `You say ${name.toLowerCase()} is at ${hours[0]} and you moved it to ${HOURS[hour % 12]}. Make both the same hour.`;
  }
  const left = ["Football", "Dinner", "Swim"].find(
    (name) =>
      has(says, name) &&
      has(asked, name) &&
      // "Lunch after football?" is about lunch.
      !has(asked, `(?:after|before) ${name}`) &&
      !puts.some((put) => put.name.toLowerCase() === name.toLowerCase()),
  );
  return left ? `You speak of ${left.toLowerCase()} and it is not in moves. If it moves too, do both.` : null;
}

/**
 * She names another hour, and he moves nothing there. What he said yes to before is not what they talk about any more, unless
 * he says that hour again himself: "Saturday is football. Sunday at five still suits me." Nor is it when she calls it off.
 */
async function takeBack(ctx: MutationCtx, weekend: Doc<"weekends">, asked: string, says: string) {
  const one = await ownIf(ctx, { weekend, me: "mia" });
  const hours = hoursIn(asked);
  if (!one || !(hours.length || wantsItOff(asked))) return;
  const real = await thingsIn(ctx, weekend._id),
    moved = movedIn(real, await thingsIn(ctx, weekend._id, one.world));
  // She wants it where it was, and he says so too. Then that is where it stands.
  const isBack = moved.every(({ thing, now }) => {
    const was = real.find(({ _id }) => _id === thing)!.at,
      day = dayOf(was) ? /\bsun(?:day)?\b/i : /\bsat(?:urday)?\b/i;
    const isSaid = (text: string) => day.test(text) && hoursIn(text).includes(hourOf(was) % 12);
    return isSaid(asked) && isSaid(says) && !hoursIn(says).includes(hourOf(now) % 12);
  });
  if (isBack) return await letGo(ctx, one, "dad");
  const named = [...hours, ...hoursIn(says)];
  if (moved.some(({ now }) => named.includes(hourOf(now) % 12))) return;
  await ctx.db.patch("weekendIfs", one._id, { yes: one.yes.filter(({ who }) => who !== "dad") });
}
/** The hours in what she said, on a round clock: "sat at 10", "make it five", "8pm". "One more" and "2 cakes" are none. */
const AN_HOUR = new RegExp(
  `\\b(?:(?:at|to|for|by|around|about|say|it|sat|saturday|sun|sunday) (\\d{1,2}|${HOURS.join("|")})(?! (?:more|of|cake|minute))|(\\d{1,2}|${HOURS.join("|")})(?::\\d\\d)? ?(?:am|pm|o['’]?clock|in the))\\b`,
  "gi",
);
const hoursIn = (text: string) =>
  [...text.matchAll(AN_HOUR)].map(([, one, two]) => {
    const said = (one ?? two!).toLowerCase();
    return (/^\d/.test(said) ? Number(said) : HOURS.indexOf(said)) % 12;
  });

/** What was moved before and does not work where it is now, in a sentence for him. */
function stuckIn(things: Thing[], moved: Thing["_id"][]): string | null {
  const his = things.filter(isHis).map((one) => ({ ...one, id: one._id, isPrivate: isPrivate(one) }));
  for (const { _id, name, at: now } of his.filter(({ _id }) => moved.includes(_id))) {
    const line = judge(his, _id, 0);
    if (line !== "works")
      return `${name} is at ${HOURS[hourOf(now) % 12]} on ${dayOf(now) ? "Sunday" : "Saturday"} in this idea, and that does not work: ${why[line] ?? "it does not fit"}.`;
  }
  return null;
}

/** All of it or nothing. Gives back why not. */
async function move(ctx: MutationCtx, weekend: Doc<"weekends">, puts: Put[]): Promise<string | null> {
  const mia = { weekend, me: "mia" as const };
  const real = await thingsIn(ctx, weekend._id),
    open = await ownIf(ctx, mia);
  let things = open ? await thingsIn(ctx, weekend._id, open.world) : real;
  const moving: Thing[] = [];
  for (const { name, day, hour } of puts) {
    const thing = things.find((one) => isHis(one) && one.name.toLowerCase() === name.toLowerCase());
    if (!thing) return `There is no ${name} in your weekend.`;
    if (isPrivate(thing)) return `${thing.name} is yours alone and has a fixed hour. You can only skip it.`;
    const to = at(day === "sunday" ? 1 : 0, hour);
    if (!isHour(to)) return "Only whole hours from 9 to 21.";
    things = things.map((one) => (one._id === thing._id ? { ...one, at: to } : one));
    moving.push({ ...thing, at: to });
  }
  const his = things.filter(isHis).map((one) => ({ ...one, id: one._id, isPrivate: isPrivate(one) }));
  // What he gives up for you does not stand in the way any more.
  const mayGive = puts.some(({ skipChoirFor }) => skipChoirFor.trim());
  const given = his.filter((one) => mayGive && one.isPrivate && moving.some((other) => meet(one, other)));
  for (const { _id, name } of moving) {
    const left = his.filter((one) => !given.includes(one)),
      line = judge(left, _id, 0);
    if (line !== "works") return `${name} does not work then: ${why[line] ?? "it does not fit"}.`;
  }
  // A yes is to the whole weekend, also to what she has moved before.
  const rest = movedIn(real, things).flatMap(({ thing }) =>
      moving.some(({ _id }) => _id === thing) ? [] : [thing],
    ),
    before = givenUp(open ?? null, things, rest).filter((one) => !moving.some((other) => meet(one, other)));
  const stuck = stuckIn(
    things.filter((one) => ![...given, ...before].some(({ _id }) => _id === one._id)),
    rest,
  );
  if (stuck) return `${stuck} Move that in the same answer, too, to an hour that works, and say both.`;
  if (!movedIn(real, things).length) {
    if (!open) return "It is there already. Say so, and move nothing.";
    // "Saturday at seven after all": all is as it was, and there is no idea left to agree on.
    await letGo(ctx, open, "dad");
    return null;
  }
  const one = open ?? (await begin(ctx, mia, moving[0]!._id));
  for (const { _id: thing, at } of moving)
    await ctx.runMutation(internal.weekend.things.put, { thing, at, world: one.world });
  const picture = pictureOf(movedIn(real, await thingsIn(ctx, weekend._id, one.world)));
  await ctx.db.patch("weekendIfs", one._id, {
    ...{ last: moving.at(-1)!._id, state: "shown", opened: true },
    yes: [
      ...one.yes.filter(({ who }) => who !== "dad"),
      { who: "dad", picture, skip: given.length + before.length > 0 },
    ],
  });
  return null;
}

/** The words he said last, for his voice. Nobody can make him say anything else out loud. */
// elsewhere-ignore: a voice changes nothing
export const words = internalMutation({
  args: { ...seat, n: v.number() },
  returns: v.string(),
  handler: async (ctx, { seat, n }) => {
    const { weekend, me } = (await find(ctx, seat)) ?? refuse("This weekend is over.");
    const says = me === "dad" && weekend.said?.n === n ? weekend.said.words : undefined;
    if (!says) refuse("He has said something else since.");
    await countWords(ctx, weekend._id);
    return says;
  },
});

const countWords = (ctx: MutationCtx, key: string) =>
  atMostForAll(ctx, "speak", key, {
    visitor: "That is a lot of listening for one hour.",
    all: "Dad has lost his voice for today.",
    instead: "The words are on the screen.",
  });
/** The same for a line that is no answer to anybody. */
export const count = internalMutation({
  args: { key: v.string() },
  returns: v.null(),
  handler: async (ctx, { key }) => {
    await countWords(ctx, key);
    return null;
  },
});
