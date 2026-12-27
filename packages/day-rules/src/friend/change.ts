// One step of a plan, as a friend would say it: another hour, somebody else, somewhere else, or something new. Whoever thought
// of it knows what is sensible. What can be known without a model is checked here: what is fixed stays, and nobody who can't
// is sent.
import { handed } from "../favours.ts";
import { hourOf } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Day, Person, Step, Thing } from "../types.ts";
import { agree, clock, inside, nameThing, personOf, upper, whoIn } from "../words.ts";

export const DOES = [
  "move",
  "give",
  "place",
  "online",
  "ride",
  "skip",
  "later",
  "shorter",
  "new",
  "keep",
] as const;
const SHORTEST = 5,
  AN_ERRAND = 30;

/** "A taxi fetches your brother at 9 and brings him to the hotel": he sits in it, and you are at work. */
function isSentFor(day: Day, thing: Thing, { says = "" }: Step): Person | undefined {
  const isSent = /^(?:(?:send|book|order|get|have) )?(?:a|the) (?:taxi|cab)\b/i.test(says),
    isYours = /\b(?:(?:takes?|brings?|drives?|collects?|fetch(?:es)?|picks?) you|with you)\b/i.test(says);
  if (!isSent || isYours || thing.firm.includes("who")) return undefined;
  const isNamed = ({ name }: Person) => says.toLowerCase().includes(name.toLowerCase());
  return day.people.find((one) => one.role === "adult" && one.key !== thing.doer && isNamed(one));
}

/** The day with this step in it, or a sentence that says why not. */
export function stepped(day: Day, step: Step): Day | string {
  const { start, end } = step;
  const who = step.who === undefined ? undefined : personOf(day, step.who),
    // "Take the other line at 8:10": nobody is driven anywhere.
    what = step.do === "ride" && who?.role === "you" ? "move" : step.do;
  if (step.who !== undefined && !who) return `There is nobody called "${step.who}".`;
  if (step.thing === undefined) return withNew(day, step, who);
  const thing = day.things.find(({ key }) => key === step.thing);
  if (!thing) return `There is no thing called "${step.thing}".`;
  if (thing.end <= hourOf(day)) return `${upper(nameThing(thing))} ${agree(thing, "is")} already over.`;
  const told = {
    ...(step.says ? { told: step.says } : {}),
    ...(step.tells ? { tells: step.tells } : {}),
    ...(step.way ? { way: step.way } : {}),
  };
  const put = (now: Thing): Day => ({
    ...day,
    things: day.things.map((one) => (one === thing ? { ...now, ...told } : one)),
  });
  // "The spare bus has air con, so the afternoon run goes ahead."
  // "Start cooking at 7:10 on her cylinder" is another hour, whatever it is called.
  const isAsItWas = start === undefined || start === thing.start || thing.end <= start;
  if (what === "keep" && isAsItWas) return thing.stuck === null ? day : put({ ...thing, stuck: null });
  if (what === "skip" || what === "later") return put({ ...thing, state: what === "skip" ? "off" : "later" });

  let now: Thing = { ...thing, state: "on" };
  // "A taxi at 8:10" to an interview at 8:30 does not move the interview.
  // "A taxi, so Cerys is home before 10": when she arrives is all that this stop is.
  const isAboutWay =
    (what === "ride" && !/\barriv/i.test(thing.title)) ||
    (step.who !== undefined && what === "give" && thing.firm.includes("time") && !thing.taken);
  if ((start !== undefined || end !== undefined) && !isAboutWay) {
    const from = start ?? thing.start;
    const { within } = thing,
      isLate = thing.firm.includes("time") && !within && from > thing.start && from < thing.end;
    // Whoever comes late to a wedding does not make it longer.
    let until = end ?? (isLate ? thing.end : from + thing.end - thing.start);
    if (until <= from) until = from + thing.end - thing.start;
    if (until - from < SHORTEST) return `${upper(nameThing(thing))} can't be over that soon.`;
    if (from < hourOf(day) && from !== thing.start)
      return `It is already ${clock(hourOf(day))}. Pick a later time for ${nameThing(thing)}.`;
    // Whoever comes late or leaves early is still there in the hours it has.
    const isWithin = from >= (within?.from ?? thing.start) && until <= (within?.until ?? thing.end);
    if (within && !isWithin && from >= within.from && from < within.until && end === undefined)
      until = within.until;
    else if (within && !isWithin)
      return `${upper(nameThing(thing))} has to be between ${clock(within.from)} and ${clock(within.until)}.`;
    if (thing.firm.includes("time") && !isWithin && !thing.stuck && from !== thing.start)
      return `The time of ${nameThing(thing)} is fixed.`;
    now = { ...now, start: from, end: until };
  }
  // A second favour right after a no is a lot to ask. What was theirs before stays theirs.
  const isMore =
    who !== undefined && who.key !== thing.doer && who.key !== thing.ride && !thing.with.includes(who.key);
  if (who && isMore && saidNo(day, who)) return tooMuch(who);
  const sent = !who && (what === "ride" || what === "give") ? isSentFor(day, thing, step) : undefined;
  if (sent) now = handed(now, sent.key);
  if (what === "ride") {
    if (who?.role === "child" || who?.key === thing.doer) return `${whoIn(day, who!.key)} can't drive there.`;
    const isSeenHome = thing.doer === null && who?.role === "adult";
    // "Dale rides home with you": nobody was there for it, and now Dale is.
    now = isSeenHome
      ? handed(now, who.key)
      : { ...now, ride: who && who.role === "adult" ? who.key : "taxi" };
  } else if (who && who.key !== thing.doer && (what === "give" || who.role !== "desk")) {
    const isNamed = thing.can?.includes(who.key) === true;
    if (thing.cannot?.includes(who.key)) return `${inside(who.name)} can't do that.`;
    if (who.role === "child" && !isNamed) return `${inside(who.name)} is a child. Ask an adult.`;
    // Pietro goes to the funeral as well. Then he can be there without you. And what you gave away you can always take back.
    const isOnlyTheirs = thing.firm.includes("who") && thing.doer !== null && who.role !== "you";
    if (isOnlyTheirs && !isNamed && !thing.with.includes(who.key))
      return `Nobody can do all of ${nameThing(thing)} for ${whoIn(day, thing.doer)}. When ${inside(who.name)} takes a part of it, that is a “new” step with a title and hours.`;
    now = handed(now, who.key);
  }
  if (step.with !== undefined) {
    const others = step.with.split(",").filter((key) => key !== now.doer && personOf(day, key)),
      asked = others
        .map((key) => personOf(day, key)!)
        .find((one) => saidNo(day, one) && !isIn(thing, one.key));
    if (asked) return tooMuch(asked);
    if (others.join() !== now.with.join()) now = { ...now, with: others };
  }
  if (what === "online") now = { ...now, place: "online", where: "Online" };
  else if (step.place)
    now = /^(?:at )?home$/i.test(step.place)
      ? { ...now, place: "home", where: HOME }
      : {
          ...now,
          where: upper(step.place),
          place: now.place === "home" || now.place === "online" ? "other" : now.place,
        };
  return thing.stuck === null && isSameAs(now, thing) ? day : put({ ...now, stuck: null });
}

const isIn = ({ doer, with: others }: Thing, key: string) => doer === key || others.includes(key);
const saidNo = (day: Day, { key, role, saidNo: isToday }: Person) =>
  role !== "desk" &&
  (isToday === true || day.blocks.some(({ who, about }) => who === key && about !== undefined));
const tooMuch = ({ name }: Person) =>
  `${inside(name)} said no today, so ask nothing more of them. Somebody else does it, or you do it yourself.`;
const isSameAs = (a: Thing, b: Thing) => JSON.stringify(a) === JSON.stringify(b);

function withNew(
  day: Day,
  { title = "", says, start, end, place, tells, way }: Step,
  who?: Person,
): Day | string {
  if (!title.trim() || start === undefined) return "Something new needs a name and an hour.";
  if (start < hourOf(day)) return `It is already ${clock(hourOf(day))}. Pick a later time.`;
  if (who && saidNo(day, who)) return tooMuch(who);
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "thing";
  let key = base;
  for (let n = 2; day.things.some((one) => one.key === key); n++) key = `${base}-${n}`;
  const isHome = !place || /^(?:at )?home$/i.test(place),
    doer = who && who.role !== "child" ? who.key : day.people.find(({ role }) => role === "you")!.key;
  const thing: Thing = {
    ...{ key, title: upper(title), place: isHome ? "home" : "other", where: isHome ? HOME : upper(place) },
    ...{ start, end: end !== undefined && end > start ? end : start + AN_ERRAND, doer, with: [], weight: 1 },
    ...{ firm: [], light: false, state: "on", stuck: null },
    ...(says ? { told: says } : {}),
    ...(tells ? { tells } : {}),
    ...(way ? { way } : {}),
  };
  return { ...day, things: [...day.things, thing] };
}

/** All of a plan. A step that can't be done is left out, and `refused` says why. */
export function followed(day: Day, steps: readonly Step[]): { day: Day; done: Step[]; refused: string[] } {
  const done: Step[] = [],
    refused: string[] = [];
  for (const step of steps) {
    const now = stepped(day, step);
    if (typeof now === "string") {
      refused.push(step.says ? `“${step.says}” can't be done. ${upper(now)}` : upper(now));
      continue;
    }
    // Nothing happens to it: nobody has to be told that.
    if (now === day) continue;
    [day] = [now];
    done.push(step);
  }
  return { day, done, refused };
}
