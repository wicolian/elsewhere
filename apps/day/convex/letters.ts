// Letters are the only thing that leaves a day. In a plan they are held: one for each person, written again after every
// change. When the plan is kept they go out, and each one gets a link to answer with.
import { inside, letters as draft, waitsFor } from "day-rules";
import type { Day } from "day-rules";
import type { MutationCtx } from "convex-elsewhere";
import { v } from "convex/values";
import { enter, key, newToken, refuse } from "./access";
import { internal } from "./_generated/api";
import type { DataModel, Doc } from "./_generated/dataModel";
import { mutation as plain } from "./_generated/server";
import { internalMutation, mutation } from "./elsewhere";
import { FELL_THROUGH, ifNo } from "./ifNo";
import { shownTo } from "./shows";
import { LETTER_CHARS } from "./sizes";
import { byOwnMail } from "./google/mail";
import { load, rowsOf } from "./rows";
import { linkOf, serviceOf } from "./google/services";

export type Ctx = MutationCtx<DataModel>;

/** Make the letters say what is true now. For real they go at once, in a copy they wait. */
export async function retell(
  ctx: Ctx,
  { _id: day, midnight, wrongBy, because }: Doc<"days">,
  before: Day,
  then: Day,
) {
  const all = await rowsOf(ctx, "letters", day);
  const no = new Set(all.filter(({ state }) => state === "no").map(({ to }) => to));
  // Whoever said no today is told that their thing waits, and not asked whether it may.
  const after = {
    ...then,
    people: then.people.map((one) => (no.has(one.key) ? { ...one, saidNo: true as const } : one)),
  };
  const noes = all.filter(({ _id }) => _id === wrongBy).map(({ to }) => to);
  const wanted = draft(before, after, noes.length ? { why: because ?? FELL_THROUGH, noes } : {}).map(
    (letter) => (after.minute < 0 ? { ...letter, text: dated(letter.text, midnight) } : letter),
  );
  const shows = shownTo(before, after);
  const said: { to: string; asks: boolean; text: string }[] = [];
  const held = ctx.world ? all.filter(({ state }) => state === "held" || state === "unneeded") : [];
  for (const { to, asks, about, text } of wanted) {
    const mine = held.find((letter) => letter.to === to);
    const says = {
      ...{ asks, about, drafted: text, at: ctx.now() },
      ...{ ifNo: ifNo(before, after, to, about), shows: shows.get(to) ?? [] },
    };
    if (mine) {
      // Your own words stay, as long as they are still about the same thing.
      const words = mine.drafted === text ? mine.text : text;
      await ctx.db.patch("letters", mine._id, { ...says, text: words, state: "held" });
      said.push({ to, asks, text: words });
      continue;
    }
    const letter = await ctx.db.insert("letters", {
      day,
      to,
      ...says,
      text,
      state: ctx.world ? "held" : "sending",
      note: null,
    });
    const name = after.people.find((person) => person.key === to)?.name ?? to;
    await ctx.effect("letter", {
      label: `A message to ${inside(name)}`,
      payload: { letter },
      run: internal.letters.send,
    });
    said.push({ to, asks, text });
  }
  // The effect cannot be taken back, but a letter nobody needs any more is not sent.
  for (const letter of held)
    if (letter.state === "held" && !wanted.some(({ to }) => to === letter.to))
      await ctx.db.patch("letters", letter._id, { state: "unneeded" });
  return said;
}

const NOON_ANYWHERE = 13 * 3_600_000;
const dateOf = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
/** "Friday 26 December". Midnight where you are is some other hour in UTC. Thirteen hours on, it is the same date in UTC as well. */
export const dateIn = (midnight: number) => dateOf.format(midnight + NOON_ANYWHERE).replace(",", "");
/** The rules write as if the day had begun. The evening before, "today" is the wrong day, and no day at all is a riddle. */
function dated(text: string, midnight: number): string {
  const on = `This is about ${dateIn(midnight)}.`;
  const [hello, ...rest] = text.split(". ");
  return [`${hello}. ${on}`, rest.join(". ").replace(/ today(?=[.?,])/g, " that day")]
    .filter(Boolean)
    .join(" ");
}

/** Runs once a letter may really go. */
export const send = internalMutation({
  args: { letter: v.id("letters") },
  handler: async (ctx, args) => {
    const letter = await ctx.db.get("letters", args.letter);
    if (letter?.state === "unneeded") return void (await ctx.db.delete("letters", letter._id));
    const day = letter && (await ctx.db.get("days", letter.day));
    if (!day || (letter.state !== "held" && letter.state !== "sending")) return;
    await replace(ctx, letter);
    await ctx.db.insert("replies", { day: day._id, letter: letter._id, token: newToken() });
    await ctx.db.patch("letters", letter._id, { state: "sent", at: ctx.now() });
    // Only the letters of a plan you kept. What you change by hand, you tell people yourself.
    if (letter.state === "held") {
      if (await isEarly(ctx, day, letter)) await ctx.db.patch("letters", letter._id, { mail: "waiting" });
      else await byOwnMail(ctx, day, letter);
    }
    if (day.sample) await ctx.scheduler.runAfter(0, internal.replies.play, { letter: letter._id });
  },
});

/** "Vik will be home for you" is only true once Vik has said yes. */
async function isEarly(ctx: Ctx, day: Doc<"days">, { to, about, asks }: Doc<"letters">): Promise<boolean> {
  const [now, letters] = await Promise.all([load(ctx, day), rowsOf(ctx, "letters", day._id)]);
  const open = letters.filter(({ state }) => ["held", "sending", "sent"].includes(state));
  return waitsFor(now, open, { to, about, asks }).length > 0;
}
/** Somebody said yes. What waited for that can leave now. */
export async function letGo(ctx: Ctx, id: Doc<"days">["_id"]) {
  const day = await ctx.db.get("days", id);
  if (!day) return;
  for (const letter of await rowsOf(ctx, "letters", id)) {
    if (letter.mail !== "waiting" || letter.state !== "sent" || (await isEarly(ctx, day, letter))) continue;
    await ctx.db.patch("letters", letter._id, { mail: undefined });
    if (!letter.passed) await byOwnMail(ctx, day, letter);
  }
}

/** So many links that were replaced still say so when somebody opens them. Older ones are old links. */
const REPLACED_KEPT = 3;

/** An open question about the same thing is not a question any more. */
async function replace(ctx: Ctx, letter: Doc<"letters">) {
  const before = await ctx.db
    .query("letters")
    .withIndex("by_day", (q) => q.eq("day", letter.day).eq("to", letter.to))
    .collect();
  const over = before.filter(
    ({ state, about }) => state === "sent" && about.some((thing) => letter.about.includes(thing)),
  );
  for (const { _id } of over) await ctx.db.patch("letters", _id, { state: "replaced" });
  const old = before.filter((one) => one.state === "replaced" || over.includes(one)).slice(0, -REPLACED_KEPT);
  for (const { _id } of old) {
    const reply = await ctx.db
      .query("replies")
      .withIndex("by_letter", (q) => q.eq("letter", _id))
      .unique();
    if (reply) await ctx.db.delete("replies", reply._id);
    await ctx.db.delete("letters", _id);
  }
}

/** Whether the messages of a plan you keep leave by themselves, through your own mail, to everybody whose address you keep. */
// elsewhere-ignore: who sends the messages gets decided in reality, for every plan too
export const byMail = plain({
  args: { day: v.id("days"), on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { day: id, on }) => {
    const { day } = await enter(ctx, id, {}, "change");
    if (day.account === null) refuse("Sign in first.");
    if (on && !linkOf(await serviceOf(ctx, day.account), "mail"))
      refuse("Your mail is not connected. Connect it first.");
    await ctx.db.patch("days", id, { byMail: on });
    return null;
  },
});

/** Your own words instead of the drafted ones, before the letter goes. */
export const write = mutation({
  args: { day: v.id("days"), ...key, to: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, to, text, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    const said = text.trim();
    if (!said) refuse("Write something, or leave the words as they were.");
    if (said.length > LETTER_CHARS) refuse(`Keep it under ${LETTER_CHARS} letters.`);
    const letter = (await rowsOf(ctx, "letters", day._id)).find(
      (one) => one.to === to && one.state === "held",
    );
    if (!letter)
      refuse(ctx.world ? "There is no message to them in this plan." : "That message has already gone out.");
    await ctx.db.patch("letters", letter._id, { text: said });
    if (ctx.world) await ctx.runMutation(internal.crew.reword, { world: ctx.world.id, to, text: said });
    return null;
  },
});

/** The owner has sent this one on, so now it is for the other person to answer. */
// elsewhere-ignore: only a letter that is out for real can be passed on
export const passOn = plain({
  args: { letter: v.id("letters"), ...key },
  returns: v.null(),
  handler: async (ctx, { letter: id, ...who }) => {
    const letter = (await ctx.db.get("letters", id)) ?? refuse("That message is gone.");
    await enter(ctx, letter.day, who, "change");
    if (!letter.passed) await ctx.db.patch("letters", id, { passed: true });
    return null;
  },
});
