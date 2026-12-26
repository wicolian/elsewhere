// "Why did you drop the swim?" A question gets an answer, also when nobody thinks about it. What the rules say here can be
// checked: to know why something changed, it is put back as it was, and whatever breaks then is the reason.
import {
  agree,
  changes,
  clock,
  doesThing,
  HOME,
  inside,
  letters,
  list,
  nameOf,
  nameThing,
  originOf,
  problems,
  TEMPERS,
  upper,
} from "day-rules";
import type { Day, Problem, TemperKey, Thing } from "day-rules";
import { flat, hourIn, HOWS, thingsIn } from "./plain";
import { low } from "./rules";
import { namesIn, whoIsAsked } from "./whom";

export type Asked = { real: Day; now: Day; temper: TemperKey };

const WHY = /\b(?:why|how come|reason|what for|explain|what's wrong with|what happened)\b/,
  WHERE = /\bwhere\b/,
  WHO = /\b(?:who|whom)\b/,
  ASKING = /\b(?:ask\w*|say yes|agree\w*|need|call|tell|told|text|write|message|know)\b/,
  SENT = /\b(?:have|has|did) (?:you|they|he|she|i)\b/,
  DONE_WHEN = /\b(?:when|what time)\b.*\b(?:done|finished|finish|home|free|over|last)\b/,
  NEXT = /\b(?:next|first)\b/,
  WORKS = /\b(?:works?|okay|ok|all right|alright|fine|problems?|clash\w*|conflicts?|sure)\b/,
  CHANGED = /\b(?:chang\w+|did you do|different|moved?|plan|happens?)\b/;
/** "What if lunch is at 2?", "why don't you ask Jo", "does 3 work for the dentist?": they want something, and ask nicely. */
const SUGGESTS =
    /\b(?:how about|what if|why (?:don't|not|can't|couldn't) (?:you|we|i)\b|possible|is there (?:a|any) way|any chance|okay to|ok to|all right to|instead|(?:will|would|can|could) (?:you|we) (?!tell|explain|say|show))\b/,
  FITS = /\b(?:what about|ok|okay|fine|works?|better|suit)\b/;
export const isOnlyAsking = (text: string): boolean => {
  const said = flat(text);
  return (
    !SUGGESTS.test(said) && !(FITS.test(said) && (/\d/.test(said) || HOWS.some(([, how]) => how.test(said))))
  );
};
/** What the rules can answer as well as anybody. "Is the dentist expensive?" is about a thing they know, and no such question. */
const PLAIN =
  /\b(?:why|how come|reason|explain|happened|where|who|whom|when|what time|how long|off|still|moved?|dropped?|cancell?ed|changed?|free|next|ask(?:ed)?|have|do(?:es|ing)?)\b/;
export const isPlain = (text: string): boolean => PLAIN.test(flat(text));

/** What the plan says about what they name. null: that is more than one thing, or nothing the rules know. */
export function aboutNamed(about: Asked, text: string): string | null {
  const { now } = about,
    said = flat(text);
  const named = [...new Map(thingsIn(now, text).map((one) => [originOf(one.key), one])).values()];
  if (named.length > 1) return null;
  if (named[0]) return aboutThing(about, named[0], said);
  const who = whoIn(now, text);
  // "Why Dad and not Jo?" is about Dad.
  if (who.length > 1 && !WHY.test(said)) return null;
  if (who[0]) return aboutPerson(about, who[0], said);
  const at = hourIn(now, null, text);
  if (at !== null) return atHour(now, at);
  return null;
}

/** An answer to anything, for when nobody else has one: at worst it is what this plan does. */
export function aboutPlan({ real, now, temper }: Asked, text: string): string {
  const said = flat(text);
  const wrong = problems(now, real).map(({ says }) => says);
  if (DONE_WHEN.test(said)) return lastOf(now, /\bhome\b/.test(said));
  if (NEXT.test(said)) return nextOf(now);
  if (WORKS.test(said) && !WHY.test(said))
    return wrong.length
      ? `Not all of it. ${wrong.slice(0, 2).join(" ")}`
      : "Yes. Everything in this plan works.";
  const did = changes(real, now).map(({ says }) => says),
    says = TEMPERS.find(({ key }) => key === temper)!.says;
  const what = did.length
    ? [...did.slice(0, MOST), ...(did.length > MOST ? [`And ${did.length - MOST} more.`] : [])].join(" ")
    : "This plan changes nothing.";
  if (WHO.test(said) && ASKING.test(said)) return whoIsAsked(real, now);
  if (/\bhow (?:many|much)\b/.test(said) && CHANGED.test(said) && did.length > 1)
    return `${did.length} changes. ${what}`;
  if (WHY.test(said)) return `${says} ${what}`;
  return CHANGED.test(said) ? what : `I only know this plan. ${what}`;
}
const MOST = 3;

function whoIn(day: Day, text: string): string[] {
  const words = new Set((flat(text).match(/[\p{L}\d'-]+/gu) ?? []).map((word) => word.replace(/'s$/, "")));
  const children = day.people.filter(({ role, name }) => role === "child" && words.has(flat(name)));
  const at = (key: string) =>
    flat(text).indexOf(flat(inside(nameOf(day, key))).replace(/^(?:the|your|my) /, ""));
  return [...namesIn(day, text), ...children.map(({ key }) => key)].sort((a, b) => at(a) - at(b));
}

const partsOf = (day: Day, thing: Thing) =>
  day.things.filter((one) => originOf(one.key) === originOf(thing.key));

function aboutThing(about: Asked, thing: Thing, said: string): string {
  const { real, now } = about,
    parts = partsOf(now, thing).sort((a, b) => a.start - b.start);
  const did = changes(real, now).filter((one) => originOf(one.thing) === originOf(thing.key));
  if (WHY.test(said)) {
    if (!did.length) return `${parts.map((one) => says(now, one)).join(" ")} I changed nothing about it.`;
    return [...new Set(did.map((one) => one.says).slice(0, 2)), because(about, thing)].join(" ");
  }
  if (WHO.test(said) && parts.some(({ state }) => state === "on"))
    return parts
      .filter(({ state }) => state === "on")
      .map((one) => `${upper(doesThing(now, one))} from ${clock(one.start)} to ${clock(one.end)}.`)
      .join(" ");
  if (WHERE.test(said)) {
    const on = parts.find(({ state }) => state === "on");
    if (on) return `${upper(nameThing(on))} ${agree(on, "is")} ${placeOf(on)}, at ${clock(on.start)}.`;
  }
  return parts.map((one) => says(now, one)).join(" ");
}

/** "The dentist is at 3 pm, until 3:40 pm." */
function says(day: Day, thing: Thing): string {
  const name = upper(nameThing(thing));
  if (thing.state === "off") return `${name} ${agree(thing, "is")} off today.`;
  if (thing.state === "later") return `${name} ${agree(thing, "waits")} for another day.`;
  if (thing.due)
    return `${upper(doesThing(day, thing))} at ${clock(thing.start)}, in time for ${clock(thing.due.by)}.`;
  const who = thing.doer === "you" ? "" : ` ${upper(doesThing(day, thing))}.`;
  return `${name} ${agree(thing, "is")} at ${clock(thing.start)}, until ${clock(thing.end)}.${who}`;
}
const placeOf = ({ place, where }: Thing) =>
  place === "online"
    ? "online"
    : where === HOME
      ? "at home"
      : `at ${A_KIND.test(where) ? `the ${where.toLowerCase()}` : inside(where)}`;
const A_KIND = /^(?:office|school|gym|station|airport|restaurant|dentist|doctor|shop|pool|park|café|cafe)$/i;

/** Why a thing is not as it was. */
function because({ real, now, temper }: Asked, thing: Thing): string {
  const isAbout = ({ things }: Problem) => things.some((key) => originOf(key) === originOf(thing.key));
  const broke = problems(real).filter(isAbout),
    fact = broke.find(({ kind }) => kind === "blocked" || kind === "stuck");
  if (fact) return fact.says;
  const had = new Set(problems(now, real).map(({ says }) => says));
  const back: Day = {
    ...now,
    things: [
      ...now.things.filter((one) => originOf(one.key) !== originOf(thing.key)),
      ...partsOf(real, thing),
    ],
  };
  const then = problems(back, real).find((one) => isAbout(one) && !had.has(one.says)) ?? broke[0];
  if (then) return `With it as it was, ${start(now, then.says)}`;
  const { says } = TEMPERS.find(({ key }) => key === temper)!;
  return `It did not have to change. That was my choice: ${start(now, says)}`;
}

/** As the second half of a sentence. */
const start = (day: Day, says: string) => (says.startsWith("You ") ? `y${says.slice(1)}` : low(day, says));

function aboutPerson(about: Asked, who: string, said: string): string {
  const { real, now } = about,
    name = inside(nameOf(now, who)),
    isChild = now.people.some(({ key, role }) => key === who && role === "child");
  if (!isChild && (ASKING.test(said) || WHY.test(said))) return whyThem(about, who, said);
  const theirs = now.things
    .filter(({ state, doer, with: others }) => state === "on" && (doer === who || others.includes(who)))
    .sort((a, b) => a.start - b.start);
  // Whoever has Leo is with him, and does not only meet him at dinner.
  const caring = isChild ? theirs.filter(({ light, doer }) => light && doer !== who) : [];
  const rows = (caring.length ? caring : theirs).map((one) =>
    one.doer === who || isChild
      ? `${upper(doesThing(now, one))} from ${clock(one.start)} to ${clock(one.end)}.`
      : `${upper(name)} is part of ${nameThing(one)}, from ${clock(one.start)} to ${clock(one.end)}.`,
  );
  const no = now.blocks.find((one) => one.who === who && one.about !== undefined);
  if (!rows.length) return no?.why ?? `${upper(name)} has nothing to do in this plan.`;
  return rows.slice(0, MOST).join(" ");
}

/** "Why do you ask Dad?" The message he would get says what about, and the rules know why that changed. */
function whyThem(about: Asked, who: string, said: string): string {
  const { real, now } = about,
    name = upper(inside(nameOf(now, who)));
  const letter = letters(real, now).find(({ to }) => to === who);
  if (!letter) {
    const no = now.blocks.find((one) => one.who === who && one.about !== undefined);
    return `${no ? `${no.why} ` : ""}This plan asks nothing of ${inside(nameOf(now, who))}.`;
  }
  const did = changes(real, now).filter(({ thing }) => letter.about.includes(thing)),
    thing = now.things.find(({ key }) => key === (did[0]?.thing ?? letter.about[0]));
  return [
    `${name} ${letter.asks ? "has to say yes" : "only hears about it"}.`,
    ...new Set(did.slice(0, 2).map(({ says }) => says)),
    ...(WHY.test(said) && thing ? [because(about, thing)] : []),
    ...(SENT.test(said) ? ["Nothing is sent before you keep this plan."] : []),
  ].join(" ");
}

const yours = (day: Day) =>
  day.things
    .filter(({ state, doer, with: others }) => state === "on" && (doer === "you" || others.includes("you")))
    .sort((a, b) => a.start - b.start);
function atHour(day: Day, at: number): string {
  const all = yours(day).filter(({ start, end }) => start <= at && at < end);
  if (!all.length) return `You have nothing on at ${clock(at)}.`;
  const until = clock(Math.max(...all.map(({ end }) => end)));
  return `At ${clock(at)} ${list(all.map((one) => start(day, upper(doesThing(day, one)))))}, until ${until}.`;
}
function lastOf(day: Day, isAway: boolean): string {
  const last = yours(day)
    .filter(({ place, where }) => !isAway || (place !== "online" && where !== HOME))
    .reduce<Thing | null>((a, b) => (a && a.end >= b.end ? a : b), null);
  if (!last) return isAway ? "You are home all day." : "You have nothing on today.";
  return `Your last thing${isAway ? " away from home" : ""} is ${nameThing(last)}, until ${clock(last.end)}.`;
}
function nextOf(day: Day): string {
  const next = yours(day).find(({ start }) => start >= day.minute);
  return next ? `Next is ${nameThing(next)}, at ${clock(next.start)}.` : "You have nothing left today.";
}
