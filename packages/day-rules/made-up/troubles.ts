import { clock, nowIn } from "../src/index.ts";
import type { Block, Shock, Thing } from "../src/index.ts";
import type { Setting } from "./day.ts";

/** What goes wrong. Null when it can't happen on this day: no child, no sick child. */
type Trouble = (setting: Setting) => Shock | null;

const HOUR = 60,
  MIDNIGHT = 24 * HOUR;
const round = (m: number) => Math.ceil(m / 5) * 5;
const shock = (says: string, given: Partial<Shock>): Shock => ({
  says,
  blocks: [],
  add: [],
  move: [],
  stuck: [],
  travel: null,
  ...given,
});
const block = (who: string, from: number, until: number, where: string | null, why: string): Block => ({
  key: `${who}-trouble`,
  who,
  from,
  until,
  where,
  why,
});
const added = (
  key: string,
  title: string,
  place: Thing["place"],
  where: string,
  start: number,
  end: number,
  given: Partial<Thing>,
): Thing => ({
  key,
  title,
  place,
  where,
  start,
  end,
  doer: "you",
  with: [],
  weight: 2,
  firm: ["time", "place", "today"],
  light: false,
  state: "on",
  stuck: null,
  ...given,
});

/** Things that have not begun, with a little time to react. */
const ahead = ({ day }: Setting) =>
  day.things.filter((t) => t.start >= Math.max(day.minute, nowIn(day) - HOUR) + 30);
const nameOf = ({ day }: Setting, key: string) => day.people.find((p) => p.key === key)!.name;
const isTrip = (t: Thing) => /^(?:Flight|Train)/.test(t.title);

const childIsIll: Trouble = (setting) => {
  const { day, dice } = setting;
  if (!day.people.some((p) => p.key === "child")) return null;
  const child = nameOf(setting, "child"),
    now = round(nowIn(day));
  const pickUp = day.things.find((t) => t.title === `Pick up ${child} from school`);
  const evening = Math.max(18 * HOUR, now + 2 * HOUR);
  const care = (from: number) =>
    added("care", `Look after ${child}`, "home", "Home", from, evening, { with: ["child"], light: true });
  // At school already: somebody has to fetch the child first.
  if (pickUp && now >= 8.75 * HOUR && now + 50 < pickUp.start && dice.chance(0.7)) {
    const home = now + 45 + round(day.travel);
    return shock(`School just called. ${child} has a fever.`, {
      move: [{ thing: pickUp.key, start: now + 45, end: now + 60 }],
      add: [care(home + 15)],
      blocks: [block("child", home + 15, MIDNIGHT, "Home", `${child} has a fever.`)],
    });
  }
  return shock(`${child} is ill.`, {
    add: [care(now)],
    blocks: [block("child", now, MIDNIGHT, "Home", `${child} is ill.`)],
  });
};

const youAreIll: Trouble = ({ day }) =>
  shock("You woke up sick.", {
    blocks: [block("you", round(nowIn(day)), MIDNIGHT, "Home", "You are sick.")],
  });

const roads: Trouble = ({ day, dice }) => {
  const [says, travel] = dice.one([
    ["The car won't start.", 45],
    ["There is snow everywhere.", 60],
    ["No trains today.", 50],
  ] as const);
  return travel > day.travel ? shock(says, { travel }) : null;
};

const moves: Trouble = (setting) => {
  const { day, dice } = setting;
  const can = ahead(setting).filter((t) => t.with.length || t.firm.includes("time"));
  if (!can.length) return null;
  const thing = dice.one(can),
    length = thing.end - thing.start;
  const start = thing.start + 30 * dice.one([-4, -3, -2, 2, 3, 4, 5, 6]);
  if (start < Math.max(nowIn(day) + 30, 8 * HOUR) || start + length > 22 * HOUR) return null;
  return shock(`${thing.title} moved to ${clock(start)}.`, {
    move: [{ thing: thing.key, start, end: start + length }],
  });
};

const runsOver: Trouble = (setting) => {
  const can = ahead(setting).filter((t) => t.end - t.start >= 45 && !isTrip(t));
  if (!can.length) return null;
  const thing = setting.dice.one(can),
    more = setting.dice.one([30, 60, 90]);
  return shock(`${thing.title} takes ${more} minutes longer.`, {
    move: [{ thing: thing.key, start: thing.start, end: thing.end + more }],
  });
};

const somebodyCant: Trouble = (setting) => {
  const things = ahead(setting),
    { day, dice } = setting;
  const can = day.people.filter(
    (p) => p.role === "adult" && things.some((t) => t.doer === p.key || t.with.includes(p.key)),
  );
  if (!can.length) return null;
  const { key, name } = dice.one(can),
    theirs = things.filter((t) => t.doer === key || t.with.includes(key));
  const until = dice.chance(0.5) ? MIDNIGHT : theirs[0]!.end;
  return shock(`${name} can't make it${until === MIDNIGHT ? " today" : ""}.`, {
    blocks: [block(key, round(nowIn(day)), until, null, `${name} can't make it.`)],
  });
};

const closed: Trouble = (setting) => {
  const can = ahead(setting).filter(
    (t) => !["home", "online"].includes(t.place) && !isTrip(t) && !t.with.includes("child"),
  );
  if (!can.length) return null;
  const { where } = setting.dice.one(can),
    why = `${where} is closed today.`;
  return shock(why, {
    stuck: ahead(setting)
      .filter((t) => t.where === where)
      .map((t) => ({ thing: t.key, why })),
  });
};

const tripCancelled: Trouble = (setting) => {
  const trip = ahead(setting).find(isTrip);
  if (!trip) return null;
  const why = `The ${trip.title.toLowerCase().split(" ")[0]} is cancelled.`;
  return shock(why, { stuck: [{ thing: trip.key, why }] });
};

const waitAtHome: Trouble = ({ day, dice }) => {
  const from = Math.max(round(nowIn(day)) + 30, 60 * dice.one([9, 10, 12, 13, 14])),
    [says, title] = dice.one([
      ["The boiler is leaking.", "Wait for the repair"],
      ["The new fridge comes today.", "Wait for the fridge"],
    ] as const);
  return from > 18 * HOUR
    ? null
    : shock(says, {
        add: [added("wait", title, "home", "Home", from, from + 60 * dice.one([2, 3, 4]), { light: true })],
      });
};

const moreWork: Trouble = (setting) => {
  const { day, dice } = setting,
    from = 60 * dice.one([9, 10, 11, 13, 14, 15, 16]);
  if (!day.people.some((p) => p.key === "boss") || from < nowIn(day) + 30) return null;
  return shock(`${nameOf(setting, "boss")} needs you in a meeting at ${clock(from)}.`, {
    add: [
      added("urgent", "Urgent meeting", "work", "Office", from, from + 60, {
        with: ["boss"],
        weight: 3,
        firm: ["time", "who", "today"],
      }),
    ],
  });
};

const schoolCloses: Trouble = (setting) => {
  const { day, dice } = setting,
    pickUp = ahead(setting).find((t) => /^Pick up \w+ from school$/.test(t.title));
  if (!pickUp) return null;
  const child = nameOf(setting, "child"),
    noon = 60 * dice.one([11, 12, 13]);
  if (noon < nowIn(day) + 30 || noon + 60 > pickUp.start) return null;
  const home = noon + 15 + round(day.travel);
  // Until the time the child is home on any other day, or has something else to do.
  const next = day.things
    .filter((t) => t !== pickUp && t.with.includes("child") && t.start > home)
    .map((t) => t.start - round(day.travel));
  const until = Math.min(pickUp.end + round(day.travel), ...next);
  if (until < home + 30) return null;
  return shock(`School closes at ${clock(noon)} today.`, {
    move: [{ thing: pickUp.key, start: noon, end: noon + 15 }],
    add: [
      added("care", `Look after ${child}`, "home", "Home", home, until, { with: ["child"], light: true }),
    ],
  });
};

const single: [string, Trouble][] = [
  ["A child is ill", childIsIll],
  ["You are ill", youAreIll],
  ["Every trip takes longer", roads],
  ["Something moved", moves],
  ["Something takes longer", runsOver],
  ["Somebody can't make it", somebodyCant],
  ["A place is closed", closed],
  ["The flight or train is cancelled", tripCancelled],
  ["You have to wait at home", waitAtHome],
  ["More work", moreWork],
  ["School closes early", schoolCloses],
];

/** Bad luck comes in twos. The second one must not touch what the first one did. */
const twoAtOnce: Trouble = (setting) => {
  const [a, b] = setting.dice
    .shuffled(single)
    .map(([, happens]) => happens(setting))
    .filter((s) => s !== null);
  if (!a || !b) return null;
  const touched = (s: Shock) => [
    ...s.move.map((m) => m.thing),
    ...s.stuck.map((m) => m.thing),
    ...s.add.map((t) => t.key),
    ...s.blocks.map((x) => x.key),
  ];
  if (touched(a).some((key) => touched(b).includes(key))) return null;
  return shock(`${a.says} ${b.says}`, {
    blocks: [...a.blocks, ...b.blocks],
    add: [...a.add, ...b.add],
    move: [...a.move, ...b.move],
    stuck: [...a.stuck, ...b.stuck],
    travel: a.travel ?? b.travel,
  });
};

export const TROUBLES: readonly [string, Trouble][] = [...single, ["Two of these at once", twoAtOnce]];
