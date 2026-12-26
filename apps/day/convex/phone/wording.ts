// What a phone gets to read. Every text is plain words, short enough to read at a red light, and says only what the rules
// or the agents have really done. The page shares the first few, so that both call a day by the same words.
import { clock, list, nameOf, problems } from "day-rules";
import type { Change, Day } from "day-rules";
import type { Channel } from "./photon";

export const APP: Record<Channel, string> = { whatsapp: "WhatsApp", imessage: "iMessage" };

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
/** A number at the start of a sentence. */
export const count = (n: number) => NUMBERS[n] ?? String(n);

const LOUD: Change["kind"][] = ["handed", "split", "ride", "online", "home", "moved", "later", "dropped"];
type Told = { kind: string; thing: string; says: string };

type Was = { key: string; start: number; state: string };
/** A day with less on it than this is hardly begun, so there is something to ask back. */
const BEGUN = 3;

/** Nothing broke. So say what their words did to the day, and they see that they were understood. */
export function stillWorks(day: Day, was: Was[]): string {
  const old = new Map(was.map((one) => [one.key, one]));
  const heard = day.things.flatMap(({ key, title, start, state, light }) => {
    const before = old.get(key);
    if (light || (before?.start === start && before.state === state)) return [];
    if (state !== "on") return before?.state === "on" ? [`${title} is not today any more.`] : [];
    return [`${title} is at ${clock(start)}${before ? " now" : ""}.`];
  });
  const rest = heard.length - 2;
  return [
    ...(heard.length ? heard.slice(0, 2) : ["Noted."]),
    ...(rest > 0 ? [`And ${rest} more.`] : []),
    "Your day still works.",
    ...(day.things.filter(({ state, light }) => state === "on" && !light).length < BEGUN
      ? ["What else is on it? Text me, like: lunch with Sam at 1."]
      : []),
  ].join(" ");
}

/** What a plan changes, beginning with what sets it apart from the others. */
export function apart<One extends Told>(changes: One[], plans: Told[][]): One[] {
  const shared = (one: Told) =>
    plans.filter((other) => other.some(({ kind, thing }) => kind === one.kind && thing === one.thing)).length;
  const loud = ({ kind }: Told) =>
    (LOUD.indexOf(kind as Change["kind"]) + LOUD.length + 1) % (LOUD.length + 1);
  return [...changes].sort((a, b) => shared(a) - shared(b) || loud(a) - loud(b));
}

/** "Seven things no longer work." */
export function broken(day: Day): string {
  const n = new Set(problems(day).flatMap(({ things }) => things)).size;
  // They asked for something, and there may be a day in which that comes true.
  if (!n) return "Your day works, but it is not what you asked for.";
  return `${count(n)} ${n === 1 ? "thing no longer works" : "things no longer work"}.`;
}

export type Offered = { name: string; changes: Told[] };
/** How many days fit in one text. The others are one word away. */
export const FIRST = 3;

/** The days to choose from. `lead` is what there is to say first: what we took for granted, or who said no. */
export function offer(day: Day, lead: string | null, plans: Offered[], link: string): string {
  const n = plans.length,
    first = Math.min(n, FIRST);
  const days = `${count(n)} ${n === 1 ? "day still does" : "days still do"}`;
  const mine = n > first ? `. My first ${count(first).toLowerCase()}` : "";
  const more = n > first ? `, or more for the other ${count(n - first).toLowerCase()}` : "";
  return [
    `${lead ? `${lead} ` : ""}${broken(day)} ${days}${mine}:`,
    ...lines(plans, 0, first),
    `Send ${either(first)} to keep one${more}.`,
    `See them: ${link}`,
  ].join("\n");
}

/** Not one of them found a way. What is left broken in the nearest one says who is missing. */
export const nothingWorks = (lead: string | null, day: Day, left: string[], link: string) =>
  [
    `${lead || broken(day)} I found no day that works.`,
    ...left.slice(0, 2),
    "Who could help? Send me a name.",
    `Or have a look yourself: ${link}`,
  ].join("\n");

export const others = (plans: Offered[]) =>
  plans.length > FIRST
    ? [
        `The other ${count(plans.length - FIRST).toLowerCase()}:`,
        ...lines(plans, FIRST, plans.length),
        "Send a number to keep one.",
      ].join("\n")
    : "Those are all the days that work.";

function lines(plans: Offered[], from: number, until: number) {
  const all = plans.map(({ changes }) => changes);
  return plans.slice(from, until).map(({ name, changes }, i) => {
    const [first, ...rest] = apart(changes, all);
    const says = first
      ? `: ${first.says.replace(/\.$/, "")}${rest.length ? `, and ${rest.length} more` : ""}`
      : "";
    return `${from + i + 1}. ${name}${says}.`;
  });
}

const either = (n: number) =>
  n === 1 ? "1" : `${Array.from({ length: n - 1 }, (_, i) => i + 1).join(", ")} or ${n}`;

/** After a day is kept. The messages to pass on follow this, one text each. */
export function keptText({ mail, pass, yours }: { mail: string[]; pass: string[]; yours: string[] }): string {
  const next = pass.length === 1 ? "message" : `${count(pass.length).toLowerCase()} messages`;
  return [
    "Kept. Your day works again.",
    ...(mail.length ? [`Your own mail tells ${list(mail)}.`] : []),
    ...(pass.length ? [`Forward the next ${next} to ${list(pass)}.`] : []),
    ...yours,
    ...(mail.length + pass.length + yours.length ? [] : ["Nobody has to know."]),
  ].join(" ");
}

/** What is still to come today, a line each. `isClear` is false while we have not understood everything they said about it. */
export function dayLines(day: Day, link: string, isClear = true): string {
  const ahead = day.things
    .filter(({ state, end }) => state === "on" && end > day.minute)
    .sort((a, b) => a.start - b.start);
  const who = (doer: string | null) => (nameOf(day, doer) === "you" ? "" : `, ${nameOf(day, doer)}`);
  const rows = ahead.slice(0, LINES).map(({ start, title, doer }) => `${clock(start)} ${title}${who(doer)}`);
  const rest = ahead.length - rows.length;
  const works = isClear ? "Your day works." : "This is your day as far as I understood it.";
  const head = problems(day).length ? broken(day) : ahead.length ? works : "Nothing more today.";
  return [head, ...rows, ...(rest > 0 ? [`And ${rest} more.`] : []), link].join("\n");
}
const LINES = 8;
