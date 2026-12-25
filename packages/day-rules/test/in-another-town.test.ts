import { describe, expect, it } from "vitest";
import { applyShock, plan, problems, pull, read, SAMPLES, TEMPERS } from "../src/index.ts";
import type { Day, Shock, Thing } from "../src/index.ts";

const typed = (text: string) => read(text, { minute: 400 }).day;
const find = (day: Day, title: RegExp): Thing => day.things.find((t) => title.test(t.title))!;
const shock = (says: string, more: Partial<Shock>): Shock => ({
  says,
  blocks: [],
  add: [],
  move: [],
  stuck: [],
  travel: null,
  ...more,
});
const stuck = (day: Day, says: string, ...titles: RegExp[]) =>
  applyShock(
    day,
    shock(says, { stuck: titles.map((title) => ({ thing: find(day, title).key, why: says })) }),
  );
const plansFor = (day: Day) => TEMPERS.map(({ key }) => ({ key, day: plan(day, key).day }));
const isOn = (day: Day, title: RegExp) => find(day, title).state === "on";
/** Really there: not on a screen, and not at your table at home. */
const inPerson = (day: Day, title: RegExp) =>
  isOn(day, title) && !["Online", "Home"].includes(find(day, title).where);

const LONDON = "train to London at 9:45, client meeting 12:30, train back 17:10, Ella's birthday party 7pm";

describe("a strike is all day, a cancelled train is one train", () => {
  const leeds = typed("call with Kim at 10, train to Leeds at 3pm");
  it("nobody takes a later train when there are none", () => {
    for (const says of [
      "Trains are on strike.",
      "All trains are cancelled.",
      "There are no trains today.",
      "The station is closed.",
    ]) {
      const day = stuck(leeds, says, /Leeds/);
      for (const after of plansFor(day)) expect(isOn(after.day, /Leeds/), `${says} ${after.key}`).toBe(false);
      expect(() => pull(day, "move", { thing: find(day, /Leeds/).key, start: 18 * 60 }), says).toThrow(
        /another time today does not help/,
      );
    }
  });
  it("but one cancelled train has a next one", () =>
    expect(
      plansFor(stuck(leeds, "The train to Leeds is cancelled.", /Leeds/)).some((after) =>
        isOn(after.day, /Leeds/),
      ),
    ).toBe(true));
});

describe("a trip has an order: out, what you do there, and back", () => {
  const day = typed(LONDON);
  it("without the way out you are not at the meeting, and you need no way back", () => {
    const strike = stuck(day, "Trains are on strike.", /to London/, /back/);
    for (const after of plansFor(strike)) {
      expect(problems(after.day, strike), after.key).toEqual([]);
      expect(inPerson(after.day, /Client/), after.key).toBe(false);
      expect(isOn(after.day, /back/), after.key).toBe(false);
    }
    const stays = pull(stuck(day, "The train to London is cancelled.", /to London/), "drop", {
      thing: find(day, /to London/).key,
    }).day;
    expect(problems(stays, day).map((p) => p.says)).toEqual([
      "Without the train to London you can't be at the client meeting.",
      "Without the train to London you don't need the train back.",
    ]);
  });
  it("without the way back you are not at the party", () => {
    const stays = pull(day, "later", { thing: find(day, /back/).key }).day;
    expect(problems(stays, day).map((p) => p.says)).toEqual([
      "Without the train back you can't be at Ella's birthday party.",
    ]);
  });
  it("nobody goes there and back for a meeting that is online now", () => {
    const online = pull(day, "goOnline", { thing: find(day, /Client/).key }).day;
    expect(problems(online, day).map((p) => p.says)).toEqual([
      "There is nothing left to do at the other end of the train to London, so you don't need it.",
    ]);
  });
  it("a train that leaves three hours later brings you there three hours later", () => {
    const late = applyShock(
      day,
      shock("Your train is 3 hours late.", {
        move: [{ thing: find(day, /to London/).key, start: 765, end: 885 }],
      }),
    );
    expect(problems(late).map((p) => p.says)).toContain(
      "Your train is 3 hours late, so you can't be at the client meeting.",
    );
    for (const after of plansFor(late))
      if (inPerson(after.day, /Client/))
        expect(find(after.day, /Client/).start, after.key).toBeGreaterThanOrEqual(885);
  });
  it("a school is where you live, so whoever is home can pick up your child while you are on the train", () => {
    const leeds = typed("coffee with Jo at 9, pick up Leo from school at 3pm, train to Leeds at 3:30pm"),
      pickUp = find(leeds, /Leo/);
    for (const [now, start] of [
      ["4 pm", 16 * 60],
      ["7 pm", 19 * 60],
    ] as const) {
      const moved = applyShock(
        leeds,
        shock(`School ends at ${now} today.`, {
          move: [{ thing: pickUp.key, start, end: start + pickUp.end - pickUp.start }],
        }),
      );
      expect(problems(moved).length, now).toBeGreaterThan(0);
      for (const after of plansFor(moved)) {
        expect(problems(after.day, moved), `${now} ${after.key}`).toEqual([]);
        expect(
          find(after.day, /Leo/).doer !== "you" || !isOn(after.day, /Leeds/),
          `${now} ${after.key}`,
        ).toBe(true);
      }
    }
  });
  it("only somebody who is there can do it for you", () => {
    const porto = typed(
      "lunch with Ann at 11, flight to Porto at 1pm, dinner with Ben in Porto at 6pm, pick up the keys in Porto at 8pm",
    );
    const keys = find(porto, /keys/).key,
      hand = (to: RegExp) =>
        pull(porto, "hand", { thing: keys, to: porto.people.find((p) => to.test(p.name))!.key });
    expect(() => hand(/Ann/)).toThrow(/Ann is in another town/);
    expect(hand(/Ben/).says).toMatch(/^Ben picks up the keys/);
  });
});

describe("a hotel check-in comes after the way there, a flight check-in before it", () => {
  const hotels = ["hotel check-in", "check in at the Ibis", "check-in at the hostel", "check-in"],
    flights = ["online check-in", "check in for my flight", "airport check-in", "check-in"];
  const checkIn = (day: Day) => find(day, /check/i).key,
    to = (day: Day, start: number) => pull(day, "move", { thing: checkIn(day), start }).says;
  it("at the hotel you can check in at any time after you land, and not before", () => {
    const { day, shocks } = SAMPLES.find((s) => s.key === "photographer")!,
      camera = applyShock(
        day,
        shocks.find((s) => s.key === "camera")!,
      );
    expect(to(camera, 11 * 60 + 20)).toBe("The hotel check-in moves from 11:30 am to 11:20 am.");
    expect(() => to(camera, 7 * 60)).toThrow(/other side of the flight to Porto/);
    for (const said of hotels) {
      const rome = typed(`flight to Rome 8:30am-11am, ${said} at 1pm`);
      expect(to(rome, 14 * 60), said).toMatch(/moves from 1 pm to 2 pm/);
      expect(() => to(rome, 7 * 60 + 30), said).toThrow(/other side of the flight to Rome/);
      const earlier = applyShock(
        rome,
        shock("The flight leaves an hour earlier.", {
          move: [{ thing: find(rome, /Rome/).key, start: 450, end: 600 }],
        }),
      );
      expect(problems(earlier), said).toEqual([]);
    }
  });
  it("for the flight you check in before it leaves", () => {
    for (const said of flights) {
      const rome = typed(`${said} 7am, flight to Rome 10am-12pm`),
        free = {
          ...rome,
          things: rome.things.map((t) => ({ ...t, firm: t.firm.filter((f) => f !== "time") })),
        };
      expect(() => to(free, 14 * 60), said).toThrow(
        /the flight to Rome|time of the check in for your flight is fixed/,
      );
    }
  });
});

it("whoever you only meet on a screen may live anywhere, so no plan asks her to be home for the plumber", () => {
  const { day, shock: moved } = read(
    "1pm zoom with Kate, plumber 1 to 3, 2pm demo at the office. The demo moved to 1:30",
    { minute: 400 },
  );
  const clash = applyShock(day, moved!),
    kate = day.people.find((p) => p.name === "Kate")!.key;
  for (const after of plansFor(clash)) expect(find(after.day, /Plumber/).doer, after.key).not.toBe(kate);
});
