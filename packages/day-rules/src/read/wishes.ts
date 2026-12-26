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
/** "Dad must not", "the pitch should not": nobody says that of what happened, so it is something they ask for. */
const MUST_NOT =
    "(?:must(?:n'?t| not| never)|should(?:n'?t| not| never)|ought not to|may not|(?:is|are) not (?:allowed |supposed )?to|(?:isn'?t|aren'?t) (?:allowed |supposed )?to|(?:does|do)(?:n'?t| not) (?:have|need) to|need(?:n'?t| not))",
  CANT = `(?:can'?t|cannot|can not|${MUST_NOT})`;
/** What people do for you. "Jo must not be late" is no word about help. */
const HELPS =
  "(?:do|help|have|look(?:ing)? after|watch|mind|babysit|take|pick(?:ing)? up|drop|collect|fetch|drive|get|bring|give|cook|cover|handle|run|deal|step in|be (?:asked|bothered|involved|disturbed|called|the one|dragged))";
const LEFT_ALONE = "(?:asked|bothered|involved|disturbed|called|troubled|dragged into (?:this|it))";
const DONT_WANT = "i (?:don'?t|do not|never) (?:want|like)",
  RATHER_NOT = `(?:${NOT}|${DONT_WANT} to|i(?:'d| would) (?:rather|prefer) not(?: to)?)`;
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
    says(`${WHO} ${MUST_NOT} ${HELPS}(?: .+)?`),
    says(`${WHO} ${CANT} be ${LEFT_ALONE}(?: .+)?`),
    says(
      `${DONT_WANT} ${WHO} (?:to ${HELPS}|helping|involved|doing|near|looking after|taking|picking up)(?: .+)?`,
    ),
    says(
      `i(?:'d| would) (?:rather|prefer(?: it)?(?: if)?) ${WHO} (?:didn'?t|did not|wouldn'?t|not) ${HELPS}(?: .+)?`,
    ),
    says(`${NOT} (?:let|have|make|get) ${WHO} ${HELPS}(?: .+)?`),
    says(`${NOT} (?:give|hand|leave) .+ (?:to|with) ${WHO}`),
    says(
      `(?:any(?:body|one)|every(?:body|one)|some(?:body|one))(?: else)? (?:but|except|other than|apart from) ${WHO}`,
    ),
    says(
      `(?:nobody|no one) (?:should|must|may|is to|can) (?:ask|bother|call|trouble|involve|disturb) ${WHO}`,
    ),
    says(
      `${WHO} (?:must|should|is to|has to) (?:have nothing to do with|stay out of|be (?:left|kept) out of|be left alone)(?: .+)?`,
    ),
    says(`${WHO} is (?:off limits|not an option|no option)`),
    says(`(?:no (?:help|favou?rs?) from|without (?:any )?help from) ${WHO}`),
  ],
  /** Whose it is, and nobody else's. */
  MINE = [
    says(
      `i(?:'d like| (?:really )?(?:want|need|have|would like))? to (?:do |give )?${WHAT} (?:myself|on my own)`,
    ),
    says(`i(?:'ll| will| must| should| do)? (?:do |give )?${WHAT} myself`),
    says(`(?:nobody|no one) else (?:should|must|can|may|is to|gets to) (?:do |give |take )?${WHAT}`),
    says(`only i (?:should|can|must|may) (?:do |give )?${WHAT}`),
    says(`${WHO} ${MUST_NOT} (?:do|give|hold|run|handle|take over) ${WHAT}`),
  ],
  KEEP = [
    says(`${WHAT} (?:has to stay|must stay|stays|is sacred|stays (?:as|where) it is)`),
    says(`${RATHER_NOT} (?:move|touch|change) ${WHAT}`),
    says(`${DONT_WANT} ${WHAT} (?:to (?:be )?)?(?:moved?|changed?)`),
    says(`${WHAT} ${CANT} (?:move|be moved|change|be changed)`),
  ],
  HAPPEN = [
    says(`${WHAT} (?:has to|must) happen`),
    says(`${RATHER_NOT} (?:cancel|drop|skip|miss) ${WHAT}`),
    says(`${DONT_WANT} ${WHAT} (?:to be )?(?:cancell?ed|dropped|skipped|called off)`),
    says(`(?:i )?(?:really |absolutely )?${CANT} (?:miss|skip|cancel|drop) ${WHAT}`),
    says(`${WHAT} ${CANT} be (?:missed|cancell?ed|dropped|skipped|called off)`),
    // Not "keep it as it is": whoever wants to keep the dentist is glad about one at five.
    says(`(?:i (?:want|need|have) to |i'?d (?:like|love) to |let me )?(?:still )?keep ${WHAT}`),
  ],
  WAIT = [
    // Until tomorrow, and not until four.
    says(
      `${WHAT} can (?:wait|be another day|happen another day)(?: (?:until|till|for)(?: (?:tomorrow|later|another day|next week|the weekend))?)?`,
    ),
    says(`${WHAT} (?:does not|doesn'?t) (?:have|need) to (?:be|happen)(?: done)?(?: (?:today|now))?`),
    says(`${WHAT} (?:isn'?t|is not) (?:that |so |very )?(?:important|a must)`),
  ],
  HOME = [
    says(
      `(?:i(?:'d| would)? (?:want|need|have|like|love) to be |i(?:'ve got to| (?:must|should|have got to|gotta)) be |let me be |get me |be )?(?:back )?home (?:by|before|at) ${WHEN}`,
    ),
    says(`${DONT_WANT} to (?:be|stay) (?:out|away) (?:after|later than|past) ${WHEN}`),
  ],
  FREE = [says("(?:keep|leave) (?:my|the) evening (?:free|clear)", "(?:i want )?(?:a|my) free evening")],
  AFTER = [says(`nothing (?:after|from) ${WHEN}`)],
  DRIVE = [says("(?:i(?:'d| would) rather not|i (?:don'?t|do not) want to|no|not) driv(?:e|ing)")];

const ASKING = [
  new RegExp(
    `^(?:my |our |the |aunt |uncle )?[\\p{L}'-]+(?: [\\p{L}'-]+)? ${MUST_NOT} (?:${HELPS}|be (?:moved|cancell?ed|changed|dropped|missed))(?![\\p{L}'])`,
    "u",
  ),
  new RegExp(`^${DONT_WANT} (?!to be late\\b)`, "u"),
  /^(?:i'd|i would) (?:rather|prefer|like|love)\b/u,
  /^(?:don'?t|do not|never) (?:let|ask|give|make|move|touch|cancel|call|bother|hand|leave|drop|skip|change)\b/u,
  /^(?:nobody|no one) (?:else )?(?:should|must|may|is to)\b/u,
  /^(?:any|every|some)(?:body|one)(?: else)? (?:but|except|other than)\b/u,
];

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

/** Without what only stands around it. */
function bare(said: string): string {
  for (let was = ""; was !== said;) said = (was = said).replace(AROUND, "");
  return said;
}

function wishIn(day: Day, part: string): Wanted | null {
  const said = bare(part);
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
  const mine = thingIn(day, named(MINE, "what")),
    not = named(MINE, "who");
  // "Maya must not do the pitch". When it is hers, that is a word about Maya.
  if (mine && isYours(day, mine) && (!not || personIn(day, not)))
    return { kind: "keep", thing: mine, what: ["who"] };
  const who = personIn(day, named(SPARE, "who"));
  // "Leo doesn't have to do his homework" is no word about whom to ask.
  if (who && day.people.some(({ key, role }) => key === who && role !== "child"))
    return { kind: "spare", who };
  const waits = thingIn(day, named(WAIT, "what"));
  if (waits) return { kind: "wait", thing: waits };
  const happens = thingIn(day, named(HAPPEN, "what"));
  if (happens) return { kind: "keep", thing: happens, what: ["today"] };
  const stays = thingIn(day, named(KEEP, "what"));
  return stays ? { kind: "keep", thing: stays, what: ["time", "who", "place", "today"] } : null;
}

const isYours = (day: Day, key: string) => day.things.some((one) => one.key === key && one.doer === "you");

/**
 * They ask for something, whoever it is about and whether or not anybody understood it: "Aunt Rosa must not bring Leo". So it
 * is nothing that went wrong, and no plan can leave it unsolved.
 */
export const isAsking = (said: string): boolean =>
  ASKING.some((one) =>
    one.test(
      partsOf(flat(said))
        .map((part) => bare(inside(flat(said), part)))
        .join(" "),
    ),
  );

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
  const cuts = [
    ...low.matchAll(/[,;\n!?]+|\.(?=\s|$)|(?<!\b(?:any|every|some)(?:body|one))\s+(?:and|but)\s+/g),
  ];
  return [...cuts, null]
    .map((cut, i) => {
      const last = cuts[i - 1];
      return trim(low, { from: last ? last.index + last[0].length : 0, to: cut ? cut.index : low.length });
    })
    .filter(({ from, to }) => to > from);
}
