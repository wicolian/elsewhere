import type { Block, Day, Firm, Person, Shock, Thing } from "../types.ts";
import { at, person, thing } from "../samples/make.ts";

const mate = (key: string, name: string, ink: number): Person => person(key, name, "adult", "work", ink);
const TODAY: Firm[] = ["today", "place"],
  AT_ITS_HOUR: Firm[] = ["today", "place", "time"];
const ONLINE = { place: "online", where: "Online" } as const;
/** Something of the shop, so any of them can do it. It has to happen today, unless `firm` says less. */
const job = (
  key: string,
  title: string,
  where: string,
  from: string,
  to: string,
  doer: string,
  more: Partial<Thing> = {},
) => thing({ key, title, place: "work", where, from, to, doer, firm: TODAY, ...more });

/** Seven made-up people who run a small bike shop. The shop is open from 9 to 6, and there is a class at a school. */
export const TEAM: { name: string; day: Day } = {
  name: "The bike shop",
  day: {
    minute: at("8:10"),
    travel: 15,
    wrong: null,
    blocks: [],
    people: [
      mate("ana", "Ana", 0),
      mate("ben", "Ben", 1),
      mate("cleo", "Cleo", 2),
      mate("dev", "Dev", 3),
      mate("eve", "Eve", 4),
      mate("finn", "Finn", 5),
      mate("gia", "Gia", 6),
      person("school", "The school", "desk", "work", 7),
      person("supplier", "The supplier", "desk", "work", 7),
    ],
    things: [
      job("open", "Open the shop", "Shop", "9:00", "11:00", "ana", { weight: 2, firm: AT_ITS_HOUR }),
      thing({
        ...ONLINE,
        key: "supplier",
        title: "Call with the supplier",
        from: "11:30",
        to: "12:00",
        doer: "ana",
        with: ["supplier"],
      }),
      job("class", "Teach bike safety", "School", "13:30", "14:30", "ana", {
        weight: 3,
        with: ["school"],
        firm: AT_ITS_HOUR,
      }),
      job("hour", "The repair hour", "Workshop", "16:30", "17:30", "ana", { weight: 2, firm: AT_ITS_HOUR }),

      job("brakes", "Fix the brakes", "Workshop", "9:00", "10:30", "ben"),
      job("wheels", "Build two wheels", "Workshop", "13:00", "15:00", "ben"),

      job("midday", "Run the shop", "Shop", "11:00", "14:30", "cleo", { weight: 2, firm: AT_ITS_HOUR }),
      thing({
        key: "dentist",
        title: "Dentist",
        place: "clinic",
        where: "Clinic",
        from: "15:30",
        to: "16:15",
        doer: "cleo",
        firm: ["time", "who", "place"],
      }),

      job("books", "The books", "Office", "9:30", "11:30", "dev", { firm: ["place"] }),
      job("sale", "Plan the spring sale", "Office", "15:00", "16:00", "dev", {
        with: ["eve"],
        firm: ["place"],
      }),
      job("till", "The till", "Shop", "18:00", "18:30", "dev", { firm: AT_ITS_HOUR }),

      job("pictures", "The new pictures", "Park", "10:00", "11:00", "eve", { firm: ["place"] }),
      job("posters", "Hang the posters", "Cafe", "16:30", "17:15", "eve", { firm: ["place"] }),

      job("parts", "Fetch the parts", "Station", "9:30", "10:15", "finn"),
      job("bikes", "Bring back two bikes", "Park", "11:45", "12:45", "finn"),
      job("red", "Paint the red bike", "Workshop", "15:00", "16:30", "finn"),

      job("close", "Run the shop", "Shop", "14:30", "18:00", "gia", { weight: 2, firm: AT_ITS_HOUR }),
    ],
  },
};

/** Somebody can't come at all today. */
export const isOut = (day: Day, who: string): Shock => {
  const name = day.people.find(({ key }) => key === who)!.name;
  const block: Block = {
    key: `out-${who}`,
    who,
    from: 0,
    until: 24 * 60,
    where: null,
    why: `${name} is out sick.`,
  };
  return { says: `${name} is out sick.`, blocks: [block], add: [], move: [], stuck: [], travel: null };
};

/** Somebody comes an hour late to the first thing they have. */
export const isLate = (day: Day, who: string): Shock => {
  const name = day.people.find(({ key }) => key === who)!.name;
  const first = day.things
    .filter((one) => one.state === "on" && one.doer === who && one.start >= day.minute)
    .sort((a, b) => a.start - b.start)[0];
  const until = (first?.start ?? day.minute) + 60;
  const block: Block = {
    key: `late-${who}`,
    who,
    from: 0,
    until,
    where: null,
    why: `${name} is an hour late.`,
  };
  return { says: `${name} is an hour late.`, blocks: [block], add: [], move: [], stuck: [], travel: null };
};
