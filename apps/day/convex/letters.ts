// Letters are the only thing that leaves a day. In a plan they are held: one for each person, written again after every
// change. When the plan is kept they go out, and each one gets a link to answer with.
import { letters as draft } from "day-rules";
import type { Day } from "day-rules";
import type { MutationCtx } from "convex-elsewhere";
import { v } from "convex/values";
import { enter, key, newToken, refuse } from "./access";
import { internal } from "./_generated/api";
import type { DataModel, Doc } from "./_generated/dataModel";
import { internalMutation, mutation } from "./elsewhere";
import { FELL_THROUGH, ifNo, kindly } from "./ifNo";
import { LETTER_CHARS } from "./sizes";
import { rowsOf } from "./rows";

export type Ctx = MutationCtx<DataModel>;

/** Make the letters say what is true now. For real they go at once, in a copy they wait. */
export async function retell(ctx: Ctx, { _id: day, midnight }: Doc<"days">, before: Day, after: Day) {
  const all = await rowsOf(ctx, "letters", day);
  const noes = all.filter(({ state, ifNo }) => state === "no" && ifNo?.some(({ says }) => says === after.wrong)).map(({ to }) => to);
  const wanted = draft(before, noes.length ? { ...after, wrong: FELL_THROUGH } : after).map((letter) => {
    const text = kindly(letter.text, noes.includes(letter.to));
    return { ...letter, text: after.minute < 0 ? dated(text, midnight) : text };
  });
  const said: { to: string; asks: boolean; text: string }[] = [];
  const held = ctx.world ? all.filter(({ state }) => state === "held" || state === "unneeded") : [];
  for (const { to, asks, about, text } of wanted) {
    const mine = held.find((letter) => letter.to === to);
    const says = { asks, about, drafted: text, at: ctx.now(), ifNo: ifNo(before, after, to, about) };
    if (mine) {
      // Your own words stay, as long as they are still about the same thing.
      const words = mine.drafted === text ? mine.text : text;
      await ctx.db.patch("letters", mine._id, { ...says, text: words, state: "held" });
      said.push({ to, asks, text: words });
      continue;
    }
    const letter = await ctx.db.insert("letters", { day, to, ...says, text, state: ctx.world ? "held" : "sending", note: null });
    const name = after.people.find((person) => person.key === to)?.name ?? to;
    await ctx.effect("letter", { label: `A message to ${inside(name)}`, payload: { letter }, run: internal.letters.send });
    said.push({ to, asks, text });
  }
  // The effect cannot be taken back, but a letter nobody needs any more is not sent.
  for (const letter of held)
    if (letter.state === "held" && !wanted.some(({ to }) => to === letter.to)) await ctx.db.patch("letters", letter._id, { state: "unneeded" });
  return said;
}

const NOON_ANYWHERE = 13 * 3_600_000;
const dateOf = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** The rules write as if the day had begun. The evening before, "today" is the wrong day, and no day at all is a riddle. */
function dated(text: string, midnight: number): string {
  // Midnight where you are is some other hour in UTC. Thirteen hours on, it is the same date in UTC as well.
  const on = `This is about ${dateOf.format(midnight + NOON_ANYWHERE).replace(",", "")}.`;
  const [hello, ...rest] = text.split(". ");
  return [`${hello}. ${on}`, rest.join(". ").replace(/ today(?=[.?,])/g, " that day")].filter(Boolean).join(" ");
}

/** "The dentist" is "the dentist" in the middle of a sentence. */
export const inside = (name: string) => name.replace(/^The /, "the ").replace(/^You$/, "you");

/** Runs once a letter may really go. */
export const send = internalMutation({
  args: { letter: v.id("letters") },
  handler: async (ctx, args) => {
    const letter = await ctx.db.get("letters", args.letter);
    if (letter?.state === "unneeded") return void (await ctx.db.delete("letters", letter._id));
    const day = letter && (await ctx.db.get("days", letter.day));
    if (!day || (letter.state !== "held" && letter.state !== "sending")) return;
    // An open question about the same thing is not a question any more.
    for (const older of await ctx.db.query("letters").withIndex("by_day", (q) => q.eq("day", day._id).eq("to", letter.to)).collect())
      if (older.state === "sent" && older.about.some((thing) => letter.about.includes(thing)))
        await ctx.db.patch("letters", older._id, { state: "replaced" });
    await ctx.db.insert("replies", { day: day._id, letter: letter._id, token: newToken() });
    await ctx.db.patch("letters", letter._id, { state: "sent", at: ctx.now() });
    if (day.sample) await ctx.scheduler.runAfter(0, internal.replies.play, { letter: letter._id });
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
    const letter = (await rowsOf(ctx, "letters", day._id)).find((one) => one.to === to && one.state === "held");
    if (!letter) refuse(ctx.world ? "There is no message to them in this plan." : "That message has already gone out.");
    await ctx.db.patch("letters", letter._id, { text: said });
    if (ctx.world) await ctx.runMutation(internal.crew.reword, { world: ctx.world.id, to, text: said });
    return null;
  },
});
