// "Not Dad", "home by 5", "lunch stays". What people ask of every plan, in the few ways that nearly everybody says it. The rest
// is for a model: here it is worse to take news for a wish than to miss one.
import type { Day, Minute, Thing, Wanted } from "../types.ts";
import { MIDNIGHT } from "../wishes/join.ts";
import { flat, inside, trim } from "./text.ts";
import type { Span } from "./text.ts";
import { timesIn } from "./times.ts";

const NOON = 12 * 60,
  EVENING = 18 * 60;
const NOT = "(?:don'?t|do not|never|not)";
const CANT = "(?:can'?t|cannot|can not|mustn'?t|must not)";
const RATHER_NOT = `(?:${NOT}|i (?:don'?t|do not) want to|i(?:'d| would) rather not)`;
const [WHO, WHAT, WHEN] = ["(?<who>[\\p{L}'-]+(?: [\\p{L}'-]+)?)", "(?<what>.+?)", "(?<when>.+)"];
const says = (...all: string[]) => new RegExp(`^(?:${all.join("|")})$`, "u");
/** Said around a wish, and no part of it. */
const AROUND =
  /^(?:please|pls|and|but|also|oh|ok|just)\s+|\s+(?:please|pls|again|today|tomorrow|tbh|for me|if possible|if you can|at all|whatever happens|no matter what)$/g;

const ADDS_NOTHING = /^(?:whatever happens|no matter what|thanks|thank you|please|pls|that'?s (?:it|all))$/;

const LOOSE_END = /^\s*(?:and|but)(?=\s)|\s,?\s*(?:and|but)(?=\s*$)/gi;

const SPARE = [
    says(`${RATHER_NOT} (?:ask|bother|trouble|call|use|involve|text) ${WHO}`),
    says(`(?:can (?:you|we|i) )?(?:do (?:it|this|that) |manage )?without ${WHO}`),
    says(`(?:not|no more) ${WHO}`),
    says(`(?:leave|keep) ${WHO} (?:alone|out of (?:this|it))`),
  ],
  KEEP = [
    says(`${WHAT} (?:has to stay|must stay|stays|is sacred|stays (?:as|where) it is)`),
    says(`${NOT} (?:move|touch|change) ${WHAT}`),
    says(`${WHAT} ${CANT} (?:move|be moved|change|be changed)`),
  ],
  HAPPEN = [
    says(`${WHAT} (?:has to|must) happen`),
    says(`${NOT} (?:cancel|drop|skip|miss) ${WHAT}`),
    says(`(?:i )?(?:really |absolutely )?${CANT} (?:miss|skip|cancel|drop) ${WHAT}`),
    says(`${WHAT} ${CANT} be missed`),
    // Not "keep it as it is": whoever wants to keep the dentist is glad about one at five.
    says(`(?:i (?:want|need|have) to |i'?d (?:like|love) to |let me )?(?:still )?keep ${WHAT}`),
  ],
  WAIT = [
    says(`${WHAT} (?:can wait|can be another day)`),
    says(`${WHAT} (?:isn'?t|is not) (?:that |so |very )?(?:important|a must)`),
  ],
  HOME = [
    says(
      `(?:i(?:'d| would)? (?:want|need|have|like|love) to be |let me be |get me |be )?(?:back )?home (?:by|before|at) ${WHEN}`,
    ),
  ],
  FREE = [says("(?:keep|leave) (?:my|the) evening (?:free|clear)", "(?:i want )?(?:a|my) free evening")],
  AFTER = [says(`nothing (?:after|from) ${WHEN}`)],
  DRIVE = [says("(?:i(?:'d| would) rather not|i (?:don'?t|do not) want to|no|not) driv(?:e|ing)")];

/** What they ask for, and the words that are left when all of that is taken out, every one of them still in its place. */
export function wishesIn(day: Day, text: string): { wishes: Wanted[]; rest: string } {
  const wishes: Wanted[] = [];
  let rest = text;
  for (const part of partsOf(flat(text))) {
    const said = inside(flat(text), part),
      wish = wishIn(day, said);
    if (wish) wishes.push(wish);
    else if (!wishes.length || !ADDS_NOTHING.test(said)) continue;
    rest = rest.slice(0, part.from) + " ".repeat(part.to - part.from) + rest.slice(part.to);
  }
  if (!wishes.length) return { wishes, rest };
  // An "and" next to a wish joins nothing any more.
  const left = rest.replace(LOOSE_END, (loose) => " ".repeat(loose.length));
  return { wishes, rest: /^[\s\p{P}]*(?:and[\s\p{P}]*)*$/iu.test(left) ? "" : left };
}

function wishIn(day: Day, part: string): Wanted | null {
  let said = part;
  for (let was = ""; was !== said;) said = (was = said).replace(AROUND, "");
  const find = (all: RegExp[]) => all.map((one) => one.exec(said)?.groups ?? one.test(said)).find(Boolean);
  const named = (all: RegExp[], group: string) => {
    const found = find(all);
    return typeof found === "object" ? found[group] : undefined;
  };

  if (find(DRIVE)) return { kind: "drive" };
  if (find(FREE)) return { kind: "free", from: EVENING, until: MIDNIGHT };
  const home = hourIn(day, named(HOME, "when"));
  if (home !== null) return { kind: "home", from: home };
  const after = hourIn(day, named(AFTER, "when"));
  if (after !== null) return { kind: "free", from: after, until: MIDNIGHT };
  const who = personIn(day, named(SPARE, "who"));
  if (who) return { kind: "spare", who };
  const waits = thingIn(day, named(WAIT, "what"));
  if (waits) return { kind: "wait", thing: waits };
  const happens = thingIn(day, named(HAPPEN, "what"));
  if (happens) return { kind: "keep", thing: happens, what: ["today"] };
  const stays = thingIn(day, named(KEEP, "what"));
  return stays ? { kind: "keep", thing: stays, what: ["time", "who", "place", "today"] } : null;
}

/** One hour and nothing else. Whoever wants to be home by five means the afternoon. */
function hourIn(day: Day, said: string | undefined): Minute | null {
  if (!said) return null;
  const [time, more] = timesIn(` at ${said}`);
  if (!time || more || time.end || !/^\S+(?: ?(?:am|pm|o'clock))?$/.test(said)) return null;
  const { minute, sure } = time.start,
    at = !sure && minute < NOON ? minute + NOON : minute;
  return at > day.minute && at < MIDNIGHT ? at : null;
}

function personIn(day: Day, said: string | undefined): string | null {
  const name = said?.replace(/^my /, "");
  return day.people.find((one) => one.role !== "you" && flat(one.name) === name)?.key ?? null;
}

/** Only when it is plain which one, and every word of theirs is about it. */
function thingIn(day: Day, said: string | undefined): string | null {
  const words = said
    ?.replace(/^(?:the|my|our) /, "")
    .replace(/ appointment$/, "")
    .match(/[\p{L}\d'-]+/gu);
  if (!words) return null;
  // "Swim" is what we call swimming ourselves.
  const has = ({ title }: Thing) =>
    words.every((word) =>
      flat(title)
        .split(/[^\p{L}\d'-]+/u)
        .some((one) => one === word || one === `${word}ming`),
    );
  const found = day.things.filter((one) => one.state === "on" && one.end > day.minute && has(one));
  return found.length === 1 ? found[0]!.key : null;
}

/** From one comma, full stop or "and" to the next. */
function partsOf(low: string): Span[] {
  const cuts = [...low.matchAll(/[,;\n!?]+|\.(?=\s|$)|\s+(?:and|but)\s+/g)];
  return [...cuts, null]
    .map((cut, i) => {
      const last = cuts[i - 1];
      return trim(low, { from: last ? last.index + last[0].length : 0, to: cut ? cut.index : low.length });
    })
    .filter(({ from, to }) => to > from);
}
