// Turning words into a day. The rules read them first, and the browser has shown what they made of it. Only when they were
// not sure of something a model reads them too. The words are deleted as soon as that is done.
// elsewhere-ignore-file: the plans of a day are closed first, and people's words must not live on in one
import {
  answersTo,
  asFriend,
  askAgain,
  asksWhen,
  asOneVisit,
  befriended,
  canItMove,
  isAbout,
  isAnotherDay,
  isOnlyHours,
  isWhenever,
  loose,
  problems,
  QUESTIONS,
  whatForIn,
  wishesIn,
  withEnds,
} from "day-rules";
import type { Day, Does, Question, Shock, Thing } from "day-rules";
import type { MutationCtx } from "../_generated/server";
import { v } from "convex/values";
import { enter, key, refuse } from "../access";
import type { Who } from "../access";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { env, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { tellDay } from "../brief";
import { openAsk } from "../desk";
import { stopAsk } from "../agents/copies";
import { atMostForAll, limiter, READ_MS, SPEND_PER_READING, WAKE_MS } from "../limits";
import { tellPhone } from "../phone/phones";
import {
  byRules,
  hear,
  hearMissed,
  mayBeTwo,
  mergeReadings,
  mildest,
  stillKept,
  takeIn,
  understood,
} from "./check";
import type { Found, Read } from "./check";
import { TOOK_TOO_LONG } from "./late";
import { load, save } from "../rows";
import { found } from "../schema";
import { TEXT_CHARS } from "../sizes";

type What = Doc<"readings">["what"];

/** Whether a model helps out where the rules understand nothing. Without one there is no point in sending such words. */
export const helped = query({ args: {}, returns: v.boolean(), handler: async () => !!env.AGENT_MODEL });

export const intoDay = mutation({
  args: { day: v.id("days"), ...key, text: v.string() },
  returns: v.null(),
  handler: (ctx, { day: id, text, ...who }) => listen(ctx, id, who, text, "day"),
});

export async function listen(
  ctx: MutationCtx,
  id: Id<"days">,
  who: Who,
  given: string,
  what: What,
  /** The question they answer with it. */
  question?: string,
): Promise<null> {
  const { day } = await enter(ctx, id, who, "change");
  const text = asOneVisit(given.trim()).replace(/ {2,}/g, " ");
  if (!text) refuse("Say something first.");
  if (text.length > TEXT_CHARS) refuse(`Keep it under ${TEXT_CHARS} letters.`);
  await atMostForAll(ctx, "read", day.account ?? day.visitor ?? day._id, {
    visitor: "That is a lot to read for one hour.",
    all: "We have read all we can today.",
  });
  if (what === "trouble" && (question || isOnlyHours(text)))
    return await answerWhen(ctx, day, text, question ?? null);
  // Plans for the day as it was a minute ago are of no use to anybody.
  const ask = await openAsk(ctx, day._id);
  if (ask) await stopAsk(ctx, ask);
  for (const old of await ctx.db
    .query("readings")
    .withIndex("by_day", (q) => q.eq("day", day._id))
    .collect())
    await ctx.db.delete("readings", old._id);

  const reading = await ctx.db.insert("readings", { day: day._id, what, text, unsure: [] });
  const now = await load(ctx, day);
  // "Not Dad. Home by 5." is nothing to think about, and somebody waits for it.
  if (env.READER_MODEL && !(what === "trouble" ? isOnlyWishes(now, text) : isNoRiddle(now, text)))
    return await askTheReader(ctx, reading);
  const {
    found: { unsure },
  } = byRulesOf(now, text);
  if (
    !unsure.length ||
    !env.AGENT_MODEL ||
    !(await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_READING })).ok
  ) {
    await finishReading(ctx, reading, null);
    return null;
  }
  // The words stay in their row. An argument of a scheduled function would be kept for days.
  await ctx.scheduler.runAfter(0, internal.words.model.words, { reading });
  await ctx.scheduler.runAfter(READ_MS, internal.words.read.done, { reading, more: null });
  return null;
}

/**
 * "From 10:30 to 2", typed after "When is the plumber coming?". It gives the plumber hours and changes nothing else. When it
 * can't be read nothing changes at all, and the question comes again in other words.
 */
async function answerWhen(ctx: MutationCtx, row: Doc<"days">, text: string, to: string | null) {
  const reading = await ctx.db
    .query("readings")
    .withIndex("by_day", (q) => q.eq("day", row._id))
    .first();
  const unsure = reading?.unsure ?? [],
    questions = reading?.questions ?? [];
  const open = [...unsure, ...questions.filter(({ thing }) => thing === null).map(({ says }) => says)].filter(
    asksWhen,
  );
  const question = open.find((one) => to === null || one === to);
  const others = { unsure: unsure.filter((one) => one !== question), questions };
  if (!question) {
    // Hours for nothing we know of. They could be about anything in the day, so they are about nothing in it.
    others.unsure = [`What happens then? Say it in one go, like "the plumber comes 10:30 to 2".`];
  } else {
    const before = await load(ctx, row),
      answers = questions.find(({ says }) => says === question)?.answers.map(({ does }) => does) ?? [],
      after = isWhenever(text)
        ? anyTime(
            before,
            answers.length
              ? answers.map((does) => answered(before, does))
              : [filledIn(before, question, "10:00")],
          )
        : filledIn(before, question, text, answers[0]);
    others.questions = questions.filter(({ says }) => says !== question);
    if (after) {
      others.questions = others.questions.map((one) => stillFree(after, one));
      const ask = await openAsk(ctx, row._id);
      if (ask) await stopAsk(ctx, ask);
      await save(ctx, row, before, after);
    } else others.unsure = [askAgain(question), ...others.unsure];
  }
  if (!reading)
    await ctx.db.insert("readings", { day: row._id, what: "trouble", text: null, unsure: others.unsure });
  else if (others.unsure.length || others.questions.length)
    await ctx.db.patch("readings", reading._id, others);
  else await ctx.db.delete("readings", reading._id);
  await tellPhone(ctx, row._id, "reading");
  return null;
}

/** The day with the one thing in it that they were asked about. Null when the answer gives it no hours, or would do more. */
function filledIn(before: Day, question: string, text: string, given?: Does): Day | null {
  for (const said of answersTo(question, text)) {
    const { found } = byRulesOf(before, said),
      { shock } = found;
    const added = found.things.length + (shock?.add.length ?? 0);
    const isMore =
      found.busy.length || found.travel !== null || found.wishes || (shock && othersIn(shock) > 0);
    if (added !== 1 || isMore || found.unsure.length) continue;
    const { day } = takeIn(before, found, said);
    // The buttons knew more about it than its name: where it is, and with whom. Only the hour is another one.
    const known = given?.shock?.add[0],
      now = known && newIn(before, day);
    if (given?.shock && known && now) {
      const long = known.end - known.start,
        end = ENDS.test(text) ? now.end : now.start + long;
      return answered(before, {
        ...given,
        shock: { ...given.shock, add: [{ ...known, start: now.start, end }] },
      });
    }
    // "The plumber is coming" was open for as long as nobody knew when.
    const troubles = day.troubles?.filter(({ says, acts }) => acts || !isAbout(said, says));
    return troubles?.length === day.troubles?.length ? day : { ...day, troubles };
  }
  return null;
}
const ENDS = /\d\s?(?:[ap]\.?m\.?)?\s?(?:to|until|till?|and|[-–])\s?\d/i;
const newIn = (before: Day, after: Day): Thing | undefined =>
  after.things.find(({ key }) => !before.things.some((one) => one.key === key));

/** "Whenever": the first of these days on which it is in nobody's way, or else the first such hour of a decent day. */
function anyTime(before: Day, days: (Day | null)[]): Day | null {
  const most = problems(before).length,
    isFine = (day: Day) => problems(day).length <= most;
  const all = days.filter((day) => day !== null),
    day = all.find(isFine) ?? all[0],
    thing = day && newIn(before, day);
  if (!thing || isFine(day)) return day ?? null;
  for (let start = FIRST_HOUR; start <= LAST_HOUR; start += 30) {
    const moved = { ...thing, start, end: start + thing.end - thing.start },
      other = { ...day, things: day.things.map((one) => (one === thing ? moved : one)) };
    if (start > before.minute && isFine(other)) return other;
  }
  return day;
}
/** The hours to choose from were free when they were asked. What has been put there since is not offered again. */
function stillFree(day: Day, question: Question): Question {
  if (question.kind !== "when" || question.thing !== null) return question;
  const most = problems(day).length,
    free = question.answers.filter(({ does }) => problems(answered(day, does)).length <= most);
  return free.length ? { ...question, answers: free } : question;
}
const FIRST_HOUR = 9 * 60,
  LAST_HOUR = 20.5 * 60;

const othersIn = ({ move, stuck, blocks, gone = [], rides = [] }: Shock) =>
  move.length + stuck.length + blocks.length + gone.length + rides.length;

/** A model reads all of it, and what the rules made of it is only what the screen shows meanwhile. */
async function askTheReader(ctx: MutationCtx, reading: Id<"readings">): Promise<null> {
  const { ok } = await limiter.limit(ctx, "modelSpend", { count: SPEND_PER_READING });
  if (ok) await ctx.scheduler.runAfter(0, internal.words.careful.words, { reading });
  await ctx.scheduler.runAfter(ok ? WAKE_MS + READ_MS : 0, internal.words.read.carefully, {
    reading,
    read: null,
  });
  await ctx.scheduler.runAfter((ok ? WAKE_MS + READ_MS : 0) + PATIENCE_MS, internal.words.read.unread, {
    reading,
  });
  return null;
}
/** When even the rules have not read it so long after their turn, the server was too busy to. */
const PATIENCE_MS = 5_000;

/** Nobody waits for a reading that does not come. The day stays as it was, and the screen offers to read it once more. */
export const unread = internalMutation({
  args: { reading: v.id("readings") },
  handler: async (ctx, { reading: id }) => {
    const { reading, row } = await stillOpen(ctx, id);
    if (!reading) return;
    await ctx.db.patch("readings", id, { text: null, unsure: [TOOK_TOO_LONG], questions: [] });
    await tellPhone(ctx, row._id, "reading");
  },
});

/**
 * A day and what went wrong with it, and the rules know what every word of it does. A model would only make them wait, unless
 * there is one that knows more than the words.
 */
function isNoRiddle(day: Day, text: string): boolean {
  if (env.SENSE_MODEL) return false;
  const heard = hear(day, text);
  return heard.troubles.length > 0 && understood(heard) === "all" && !mayBeTwo(byRules(day, heard).found);
}

/** They ask something of every plan, and the rules know every word of it. */
function isOnlyWishes(day: Day, text: string): boolean {
  const { wishes, rest } = day.things.length ? wishesIn(day, text) : { wishes: [], rest: text };
  return !!wishes.length && !/[\p{L}\p{N}]/u.test(rest) && !byRulesOf(day, text).found.unsure.length;
}

const byRulesOf = (day: Day, text: string) => byRules(day, hear(day, text));

/** What a model needs to know to go on from where the rules stopped. */
export const brief = internalQuery({
  args: { reading: v.id("readings") },
  handler: async (ctx, { reading }) => {
    const row = await ctx.db.get("readings", reading);
    const day = row && (await ctx.db.get("days", row.day));
    if (!day || row.text === null) return null;
    const now = await load(ctx, day);
    return { what: row.what, text: row.text, day: tellDay(now), ...byRulesOf(now, row.text) };
  },
});

/** What the careful reader gets: the words, and the day they are about. */
export const told = internalQuery({
  args: { reading: v.id("readings") },
  handler: async (ctx, { reading }) => {
    const row = await ctx.db.get("readings", reading);
    const day = row && (await ctx.db.get("days", row.day));
    if (!day || row.text === null) return null;
    const isSample = !!day.sample;
    return { what: row.what, text: row.text, day: await load(ctx, day), asked: row._creationTime, isSample };
  },
});

/** The model has read it, or has not in time. Whichever comes first counts. */
export const done = internalMutation({
  args: { reading: v.id("readings"), more: v.union(found, v.null()) },
  handler: (ctx, { reading, more }) => finishReading(ctx, reading, more),
});

/** The careful reader is done. Without an answer the rules read it, and what they left out nobody has read: that is said. */
export const carefully = internalMutation({
  args: { reading: v.id("readings"), read: v.union(found, v.null()) },
  handler: async (ctx, { reading: id, read }) => {
    const { reading, row } = await stillOpen(ctx, id);
    if (!reading) return;
    const before = await load(ctx, row);
    if (read) {
      const { text, what } = reading,
        // What the rules know of a day they have just been told is in there already, see `asShown`.
        all =
          what === "day" || read.eased
            ? read
            : mildest(before, hearMissed(before, stillKept(before, read, text), text), text);
      await close(ctx, reading, row, before, takeIn(before, all, reading.text), read.questions ?? []);
    } else {
      const taken = takeIn(before, byRulesOf(before, reading.text).found, reading.text);
      // Nobody has to check what the rules were sure of. A day in which nothing went wrong they can't tell from half a day.
      const heard = hear(before, reading.text);
      if (understood(heard) === "left out" || (reading.what === "day" && !heard.troubles.length))
        taken.unsure.push("I could not read this as carefully as I wanted to. Check that the day is right.");
      await close(ctx, reading, row, before, taken, []);
    }
  },
});

const A_DAY = 24 * 3_600_000;
/** Somebody who understands people has read it, see `careful.ts`. Their words become the day as they are, and only the hours are ours. */
export const befriend = internalMutation({
  args: { reading: v.id("readings"), written: v.string(), eight: v.optional(v.array(v.string())) },
  returns: v.boolean(),
  handler: async (ctx, { reading: id, written, eight }) => {
    const { reading, row } = await stillOpen(ctx, id),
      friend = asFriend(written);
    if (!reading || !friend) return !reading;
    let before = await load(ctx, row);
    if (reading.what === "day" && isAnotherDay(before, friend)) {
      await ctx.db.patch("days", row._id, { midnight: row.midnight + A_DAY });
      before = { ...before, minute: before.minute - 24 * 60 };
    }
    const after = befriended(before, withEnds(before, friend, reading.text));
    await save(
      ctx,
      row,
      before,
      eight && after.friend?.problem ? { ...after, friend: { ...after.friend, eight } } : after,
    );
    await ctx.db.delete("readings", id);
    await tellPhone(ctx, row._id, "reading");
    return true;
  },
});

async function finishReading(ctx: MutationCtx, id: Id<"readings">, more: Found | null) {
  const { reading, row } = await stillOpen(ctx, id);
  if (!reading) return;
  const before = await load(ctx, row),
    sure = byRulesOf(before, reading.text);
  await close(
    ctx,
    reading,
    row,
    before,
    takeIn(before, more ? mergeReadings(sure, more) : sure.found, reading.text),
    [],
  );
}

type Open = Omit<Doc<"readings">, "text"> & { text: string };
async function stillOpen(
  ctx: MutationCtx,
  id: Id<"readings">,
): Promise<{ reading: Open; row: Doc<"days"> } | { reading: null; row: null }> {
  const reading = await ctx.db.get("readings", id);
  const row = reading && (await ctx.db.get("days", reading.day));
  return row && reading.text !== null
    ? { reading: { ...reading, text: reading.text }, row }
    : { reading: null, row: null };
}

/** The day as it is now, the words are gone, and what is left to ask stays until somebody answers it. */
async function close(
  ctx: MutationCtx,
  reading: Open,
  row: Doc<"days">,
  before: Day,
  { day, unsure, changed }: Read,
  asked: Question[],
) {
  await save(ctx, row, before, day);
  const canMove = canItMove(day, reading.text);
  // "When is the demo laptop at the office?" Nobody has an hour for what only went wrong.
  const isTrouble = ({ kind, about }: Question) =>
    kind === "when" && day.troubles?.some(({ says, acts }) => !acts && isAbout(about, says));
  // They told us what went wrong and nothing in the day minds. That is asked about, and never called a day that works.
  const whatFor = asked.length || !changed ? null : whatForIn(before, day, reading.text);
  if (whatFor) unsure = unsure.filter((one) => !(one.startsWith("What does") && one.includes(whatFor.about)));
  const questions = [
    ...asked.filter((one) => !isTrouble(one)),
    ...(whatFor ? [whatFor] : []),
    ...(canMove ? [canMove] : []),
  ].slice(0, QUESTIONS);
  if (!changed && !unsure.length && !questions.length)
    unsure.push(
      reading.what === "day"
        ? "I could not find anything to do in that. Try something like: dentist at 11, lunch with Dad at 1."
        : "I could not make out what changed. Say who can't do what, or what has a new time.",
    );
  if (unsure.length || questions.length)
    await ctx.db.patch("readings", reading._id, { text: null, unsure, questions });
  else await ctx.db.delete("readings", reading._id);
  await tellPhone(ctx, row._id, "reading");
}

/** A tap on an answer. Everything it does was decided when the question was asked, so no model has to read it. */
export const answer = mutation({
  args: { day: v.id("days"), ...key, question: v.string(), answer: v.number() },
  returns: v.null(),
  handler: async (ctx, { day: id, question, answer: which, ...who }) => {
    const { day: row } = await enter(ctx, id, who, "change");
    const reading = await ctx.db
      .query("readings")
      .withIndex("by_day", (q) => q.eq("day", row._id))
      .first();
    const asked = reading?.questions?.find((one) => one.key === question),
      does = asked?.answers[which]?.does;
    if (!reading || !does) refuse("That question is answered already.");
    if (does.shock || does.loosen !== null || does.wishes) {
      const ask = await openAsk(ctx, row._id);
      if (ask) await stopAsk(ctx, ask);
      const before = await load(ctx, row);
      await save(ctx, row, before, answered(before, does));
    }
    const now = await load(ctx, row);
    const questions = reading.questions!.flatMap((one) =>
      one.key === question ? [] : [stillFree(now, one)],
    );
    if (questions.length || reading.unsure.length) await ctx.db.patch("readings", reading._id, { questions });
    else await ctx.db.delete("readings", reading._id);
    await tellPhone(ctx, row._id, "reading");
    return null;
  },
});

/** They have decided about this thing themselves, so nothing about moving it is asked any more. */
export async function decided(ctx: MutationCtx, day: Id<"days">, thing: string) {
  const reading = await ctx.db
    .query("readings")
    .withIndex("by_day", (q) => q.eq("day", day))
    .first();
  const questions = reading?.questions?.filter(
    ({ answers }) => !answers.some(({ does }) => does.loosen === thing),
  );
  if (!reading || reading.text !== null || !questions || questions.length === reading.questions!.length)
    return;
  if (questions.length || reading.unsure.length) await ctx.db.patch("readings", reading._id, { questions });
  else await ctx.db.delete("readings", reading._id);
  await tellPhone(ctx, day, "reading");
}

function answered(before: Day, { shock, loosen, wishes = [] }: Does): Day {
  const { day } = takeIn(before, {
    people: [],
    things: [],
    busy: [],
    travel: null,
    shock,
    wishes,
    unsure: [],
  });
  return {
    ...day,
    // An answer says more about what happened. It is not a second thing that went wrong.
    wrong: before.wrong ?? (shock?.says || null),
    things: day.things.map((one) => (one.key === loosen ? loose(one) : one)),
  };
}
