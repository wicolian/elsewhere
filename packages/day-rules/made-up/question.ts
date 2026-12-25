import type { Block, Day, Person, Thing } from "../src/index.ts";
import type { MadeUp } from "./day.ts";
import { firmOf, referee } from "./referee.ts";

const HOME = "Home",
  ONLINE = "Online";
const time = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** The things you still can do something about. Their number in the question is their place in this list. */
const ahead = (day: Day) => day.things.filter((t) => t.end > day.minute);

const whoIs = ({ role, side }: Person) =>
  role === "child"
    ? "a child"
    : role === "desk"
      ? "a business"
      : side === "work"
        ? "somebody from work"
        : "family or a friend";

/** A day that fell apart as plain text, for whoever wants to fix it: a language model, or you. It says all that the planner knows. */
export function question(made: MadeUp): string {
  const { day } = made;
  const name = (key: string | null) => day.people.find((p) => p.key === key)?.name ?? "nobody";
  const over = day.things.filter((t) => t.end <= day.minute);
  const line = (t: Thing, i: number) =>
    t.state !== "on"
      ? `${i + 1}. ${t.title} is off already. ${t.stuck ?? ""} Write: ${i + 1} | another day`
      : [
          `${i + 1}. ${time(t.start)} to ${time(t.end)}, ${t.title}. Who does it: ${name(t.doer)}.`,
          t.with.length && `Also there: ${t.with.map(name).join(", ")}.`,
          `Where: ${t.where}.`,
          t.weight === 3 && "This is what the day is about.",
          firmOf(made, t, "today") && "It has to happen today.",
          firmOf(made, t, "time") && "The time is fixed.",
          firmOf(made, t, "place") && "The place is fixed.",
          firmOf(made, t, "who") && "Nobody else can do it.",
          t.light &&
            "One only has to be there, so something else fits next to it at the same place or online.",
          t.stuck && `It can't happen like this: ${t.stuck}`,
        ]
          .filter(Boolean)
          .join(" ");
  const busy = (b: Block) =>
    b.from === b.until
      ? `Right now: ${b.why}`
      : `${name(b.who)}, ${time(b.from)} to ${time(b.until)}: ${b.where ? `has to be here: ${b.where}` : "can't do anything"}. ${b.why}`;
  return [
    "My day just fell apart. Please make a plan that works.",
    "",
    `What went wrong: ${day.wrong}`,
    day.minute < 0
      ? `It is ${time(day.minute + 24 * 60)} on the evening before.`
      : `It is ${time(day.minute)}.`,
    `Every trip between two places takes ${day.travel} minutes.`,
    "",
    "People:",
    ...day.people.filter((p) => p.role !== "you").map((p) => `${p.name}: ${whoIs(p)}`),
    "",
    "Who is busy or can't leave:",
    ...(day.blocks.length ? day.blocks.map(busy) : ["Nobody"]),
    ...(over.length
      ? [
          "",
          "Already over:",
          ...over.map((t) => `${time(t.start)} to ${time(t.end)}, ${t.title}. Where: ${t.where}.`),
        ]
      : []),
    "",
    "The rest of the day:",
    ...ahead(day).map(line),
    "",
    "What a plan has to respect:",
    "Nobody can be in two places at once, and everybody needs the time for the trip.",
    "Right now you are where your last thing was, or at home. Nothing moves to a time when you can't be there yet.",
    "Everybody who is there now still has to be there, but whoever takes a thing over can be one of them.",
    "What is fixed stays as it is. What has to happen today happens today. Everything else can move, get shorter, go to somebody else or wait for another day.",
    "Nothing moves into the past or into the night, and shops, clinics and offices keep their usual hours.",
    "Ask the right people: a child can't be in charge, a colleague does not fetch your child, and your dad does not give your pitch.",
    "Family and friends who are only in a call today may live anywhere. They can take over what is online, and nothing else unless there is no other way.",
    "Nobody is asked to help out on their own birthday, unless there is no other way.",
    "Only a cancelled flight or train can be swapped for a later one: a flight at least an hour later, a train at least half an hour later.",
    "",
    "Answer with one line for every number above, and nothing else:",
    "number | start to end | who does it | where",
    "If a thing waits for another day: number | another day",
    "If somebody takes over in the middle, write two lines with the same number.",
    "For example:",
    `1 | 09:00 to 09:30 | ${day.people.find((p) => p.role === "adult")?.name ?? "You"} | Online`,
    "2 | another day",
  ].join("\n");
}

/** The day that an answer describes, and the lines in it that make no sense. */
export function answered({ day }: MadeUp, answer: string): { day: Day; unread: string[] } {
  const things = day.things.filter((t) => t.end <= day.minute),
    unread: string[] = [],
    coming = ahead(day);
  for (const line of answer.split("\n").filter((l) => /^\W*\d+\s*\|/.test(l))) {
    const [number = "", when = "", who = "", where = ""] = line
      .replace(/^\W+/, "")
      .split("|")
      .map((cell) => cell.trim());
    const was = coming[Number(number) - 1],
      before = things.filter((t) => t.key.split("~")[0] === was?.key).length;
    const clocks = [...when.matchAll(/(\d{1,2})[:.](\d{2})/g)].map(
      ([, hour, minute]) => Number(hour) * 60 + Number(minute),
    );
    const doer = day.people.find((p) => p.name.toLowerCase() === who.toLowerCase());
    if (was && /another day/i.test(when)) things.push(was.state === "on" ? { ...was, state: "later" } : was);
    else if (was && clocks.length === 2 && clocks[0]! < clocks[1]! && doer)
      things.push(changed(day, was, before, clocks[0]!, clocks[1]!, doer, where));
    else unread.push(`Can't read "${line.trim()}"`);
  }
  return { day: { ...day, things }, unread };
}

function changed(
  day: Day,
  was: Thing,
  part: number,
  start: number,
  end: number,
  doer: Person,
  said: string,
): Thing {
  const is = (where: string) => said.toLowerCase() === where.toLowerCase();
  const at =
    !said || is(was.where)
      ? { place: was.place, where: was.where }
      : is(ONLINE)
        ? { place: "online" as const, where: ONLINE }
        : is(HOME)
          ? { place: "home" as const, where: HOME }
          : { place: "other" as const, where: said };
  const isRebooked =
    !/^pick up/i.test(was.title) && (was.place === "airport" || was.place === "station") && start > was.start;
  // The restaurant does not come along when dinner is at home.
  const isDesk = (key: string) => day.people.some((p) => p.key === key && p.role === "desk");
  return {
    ...was,
    ...at,
    start,
    end,
    key: part ? `${was.key}~${part + 1}` : was.key,
    doer: doer.key,
    with: was.with.filter(
      (p) => p !== doer.key && !(at.place === "home" && was.place !== "home" && isDesk(p)),
    ),
    stuck: isRebooked || at.where !== was.where ? null : was.stuck,
  };
}

/** Everything wrong with an answer, by the same referee that looks at our own plans. Empty: it works. */
export function judge(made: MadeUp, answer: string): string[] {
  const { day, unread } = answered(made, answer);
  return [...unread, ...referee(made, day)];
}
