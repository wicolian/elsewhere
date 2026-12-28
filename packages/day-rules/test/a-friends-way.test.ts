// A day in somebody's own words, read and planned by somebody who understands people. What they think of is theirs. What is
// checked here is what no plan may do to the people in it, whatever was thought of.
import { expect, test } from "vitest";
import {
  asFriend,
  befriended,
  beginningOf,
  beginningsOf,
  chosenOrder,
  eased,
  followed,
  ideasOf,
  isAnotherDay,
  isSameWay,
  movedAnyway,
  problems,
  pull,
  spares,
  TEMPERS,
  toTell,
  wayOf,
  withEnds,
} from "../src/index.ts";
import type { Block, Day, Person, Thing } from "../src/index.ts";

const person = (key: string, name: string, role: Person["role"] = "adult"): Person => ({
  ...{ key, name, role, side: "home", ink: 0 },
});
const stop = (key: string, title: string, start: number, doer: string, more: Partial<Thing> = {}): Thing => ({
  ...{ key, title, start, end: start + 60, doer, with: [], place: "work", where: "Office", weight: 2 },
  ...{ firm: [], light: false, state: "on", stuck: null },
  ...more,
});
const no = (who: string, about: Thing): Block => ({
  ...{ key: `no-${who}`, who, from: about.start, until: about.end, where: null, about: about.key },
  why: "They said no.",
});
const day = (things: Thing[], blocks: Block[] = []): Day => ({
  ...{ minute: 6 * 60, travel: 20, wrong: "The scan was moved.", things, blocks },
  friend: { problem: "The scan was moved.", plans: [], facts: [] },
  people: [person("you", "You", "you"), person("sipho", "Sipho"), person("orla", "Orla")],
});
const plan = (steps: object[], messages: object[] = []) =>
  JSON.stringify({ says: "A way out.", steps, open: null, messages });

const talk = stop("talk", "Present the budget", 11 * 60, "sipho", { firm: ["time", "who", "place"] }),
  scan = stop("scan", "Scan", 11 * 60 + 30, "you", { where: "Clinic" });

test("what somebody said no to comes back to you, once you are free then", () => {
  const way = wayOf(
    day([talk, scan], [no("sipho", talk)]),
    plan([{ n: 2, do: "later", says: "Move the scan" }]),
  );
  expect(way?.steps.map(({ thing, who }) => [thing, who])).toEqual([
    ["scan", undefined],
    ["talk", "you"],
  ]);
  expect(way?.wrong).toEqual([]);
});

test("whoever said no is asked for nothing else, and gets no message either", () => {
  const cake = stop("cake", "Collect the cake", 15 * 60, "you"),
    post = stop("post", "Take the parcel to the post", 11 * 60, "sipho");
  const way = wayOf(
    day([post, cake], [no("sipho", post)]),
    plan(
      [
        { n: 1, do: "give", who: "Orla", says: "Orla takes the parcel" },
        { n: 2, do: "give", who: "Sipho", says: "Sipho collects the cake" },
      ],
      [
        { to: "Sipho", asks: true, text: "Could you collect the cake?" },
        { to: "Orla", asks: true, text: "Could you take the parcel?" },
      ],
    ),
  );
  expect(way?.steps.map(({ thing }) => thing)).toEqual(["post"]);
  expect(way?.wrong.join()).toContain("Sipho said no today");
  expect(way?.steps.flatMap(({ tells = [] }) => tells.map(({ name }) => name))).toEqual(["Orla"]);
});

test("nobody is asked to move something that stays where it is", () => {
  const lunch = stop("lunch", "Lunch with Orla", 13 * 60, "you", { with: ["orla"] });
  const way = wayOf(
    day([scan, lunch]),
    plan(
      [{ n: 1, do: "later", says: "Move the scan" }],
      [{ to: "Orla", asks: true, text: "Can we move lunch?" }],
    ),
  );
  expect(way?.steps.flatMap(({ tells = [] }) => tells)).toEqual([]);
});

const morning = (now: string) =>
  asFriend(
    JSON.stringify({
      ...{ now, people: [], facts: [], away: [], problem: "The car won't start.", plans: [] },
      stops: [{ title: "Exam", start: "9:00", end: "11:00", who: "you", wrong: "The car won't start." }],
    }),
  )!;

test("a morning told in the afternoon is tomorrow's, and one told that morning is not", () => {
  const empty = day([]);
  delete empty.friend;
  expect(isAnotherDay({ ...empty, minute: 13 * 60 }, morning("7:20"))).toBe(true);
  expect(isAnotherDay({ ...empty, minute: 7 * 60 + 30 }, morning("7:20"))).toBe(false);
  expect(isAnotherDay({ ...empty, minute: 13 * 60 }, morning(""))).toBe(true);
});

test("a stop with a wrong turn in it is still there, with the reason, in the day that was read", () => {
  const { minute, ...rest } = day([]);
  const read = befriended({ ...rest, minute: Math.min(minute, 0) }, morning("7:20"));
  expect(read.things.map(({ title, start, stuck }) => [title, start, stuck])).toEqual([
    ["Exam", 9 * 60, "The car won't start."],
  ]);
});

test("later today is not another day, and tomorrow is", () => {
  const lunch = stop("lunch", "Lunch", 13 * 60, "you");
  const step = { n: 1, do: "later", start: "13:30" };
  expect(wayOf(day([lunch]), plan([{ ...step, says: "Lunch moves to 1:30 pm" }]))?.steps[0]?.do).toBe("move");
  expect(wayOf(day([lunch]), plan([{ ...step, says: "Lunch moves to tomorrow" }]))?.steps[0]?.do).toBe(
    "later",
  );
});

test("nothing is planned before the hour they told, whatever our clock says", () => {
  const cook = stop("cook", "Cook the stew", 9 * 60, "you", { end: 14 * 60, stuck: "The gas has run out." }),
    noon = { ...day([cook]), minute: 6 * 60 };
  noon.friend = { ...noon.friend!, hour: 11 * 60 };
  const fetched = (start: string) =>
    wayOf(
      noon,
      plan([
        { do: "new", title: "Fetch the gas", start, who: "Sipho", says: "Sipho fetches the gas" },
        { n: 1, do: "move", start: "12:00", end: "14:00", says: "Cook from noon" },
      ]),
    )?.wrong;
  expect(fetched("9:00")?.join()).toContain("It is already 11 am");
  expect(fetched("11:15")).toEqual([]);
});

test("whoever moves what others have set is asked to look again, and not when it is inside its hours", () => {
  const viva = (more: Partial<Thing> = {}) =>
    stop("viva", "Viva", 11 * 60, "you", { firm: ["time"], stuck: "You have no kit.", ...more });
  const later = plan([{ n: 1, do: "move", start: "13:15", says: "Do the viva at 1:15 pm" }]);
  expect(wayOf(day([viva()]), later)?.wrong.join()).toContain("“Viva” is at 11 am");
  expect(wayOf(day([viva({ within: { from: 9 * 60, until: 16 * 60 } })]), later)?.wrong).toEqual([]);
});

test("another person in a room that somebody else has is no way out, and another hour is one", () => {
  const talk = stop("talk", "Present the budget", 9 * 60, "you", { stuck: "HR has the room.", taken: true });
  const wrong = (step: object) =>
    wayOf(day([talk]), plan([{ n: 1, says: "This is what we do", ...step }]))?.wrong;
  expect(wrong({ do: "give", who: "Orla" })?.join()).toContain("somebody else has it then");
  expect(wrong({ do: "move", start: "14:00", end: "15:00" })).toEqual([]);
  expect(wrong({ do: "place", place: "The canteen" })).toEqual([]);
  expect(wrong({ do: "place", place: "The other room" })?.length).toBe(1);
});

test("two who need the same yards: once one of them comes later, the other one has them", () => {
  const vet = stop("vet", "Test the heifers", 7 * 60, "you", { stuck: "Both need the yards.", taken: true }),
    shearers = stop("shearers", "Shear the sheep", 7 * 60, "orla", { ...vet, key: "shearers", doer: "orla" });
  const wrong = (step: object) =>
    wayOf(
      day([vet, shearers]),
      plan([
        { n: 1, do: "keep", says: "The vet comes at 7" },
        { n: 2, ...step },
      ]),
    )?.wrong;
  expect(wrong({ do: "give", who: "Sipho", says: "Sipho helps" })?.length).toBe(2);
  expect(wrong({ do: "move", start: "8:30", end: "9:30", says: "The shearers begin later" })).toEqual([]);
});

test("a plan that says another hour gets it, also when it calls that keeping it", () => {
  const cook = stop("cook", "Cook", 7 * 60, "you", { stuck: "The gas is empty." });
  const way = wayOf(
    day([cook]),
    plan([
      { n: 1, do: "keep", start: "7:10", end: "8:10", says: "Cook on her cylinder" },
      { do: "new", title: "Fetch her cylinder", start: "6:50", end: "7:10", says: "Fetch it first" },
    ]),
  );
  expect(way?.wrong.filter((says) => says.includes("at the same time"))).toEqual([]);
});

test("a wrong bracket in the ideas does not lose the day", () => {
  const written = JSON.stringify({
    ...{ now: null, people: [], facts: [], away: [], problem: "HR has the room." },
    stops: [{ title: "Present the budget", start: "9:15", end: "10:15", who: "you", takenBy: "HR" }],
    plans: [],
  }).replace(/\[\]\}$/, '[{"says":"Another hour"}]}]}');
  expect(asFriend(written)?.stops.map(({ title, taken }) => [title, taken])).toEqual([
    ["Present the budget", true],
  ]);
});

test("when what they tell later makes it right again, the day says so", () => {
  const read = (problem: string) =>
    asFriend(
      JSON.stringify({
        ...{ now: null, people: [], facts: [], away: [], problem, plans: [] },
        stops: [{ title: "Test the heifers", start: "12:00", end: "13:00", who: "you" }],
      }),
    )!;
  expect(befriended(day([scan]), read("")).friend?.solved).toBe(true);
  expect(befriended(day([scan]), read("The vet is late.")).friend?.solved).toBeUndefined();
});

test("a short way between two stops is said and does not throw the plan away, and the best of all bad ones is still told", () => {
  const keys = stop("keys", "Get the keys", 12 * 60, "you", {
      where: "The agent",
      stuck: "Not ready before 1.",
    }),
    today = day([scan, keys]);
  const left = (way: NonNullable<ReturnType<typeof wayOf>>) =>
    problems(followed(today, way.steps).day, today).map(({ kind }) => kind);
  const close = wayOf(today, plan([{ n: 2, do: "move", start: "12:35", says: "Get them at 12:35" }]))!;
  expect(left(close)).toEqual(["travel"]);
  expect(left(eased(today, close))).toEqual([]);
  expect(eased(today, close).open).toContain("the way takes about 20 minutes");
  const both = wayOf(today, plan([{ n: 2, do: "move", start: "12:10", says: "Get them at 12:10" }]))!;
  expect(left(eased(today, both))).toEqual(["clash"]);
  expect(left(eased(today, both, true))).toEqual([]);
  expect(eased(today, both, true).open).toContain("at the same time");
});

test("a trouble that is on no stop goes to the stop that it is about, and not to the first one", () => {
  const read = asFriend(
    JSON.stringify({
      ...{ now: null, people: [], facts: [], away: [], problem: "You have no gift for your anniversary." },
      stops: [
        { title: "Work", start: "8:00", end: "14:00", who: "you" },
        { title: "Buy a gift", start: "14:30", end: "15:00", who: "you" },
        { title: "Gym", start: "16:00", end: "17:00", who: "you" },
      ],
      plans: [
        { says: "Shop, then the gym.", steps: [{ n: 3, do: "move", start: "17:00", says: "Gym at 5." }] },
      ],
    }),
  )!;
  const stuck = befriended(day([]), read).things.flatMap(({ title, stuck }) => (stuck ? [title] : []));
  expect(stuck).toEqual(["Buy a gift"]);
});

test("you may skip a stop on a day of your own, but not the one that the day is about", () => {
  const lesson = stop("lesson", "English class", 18 * 60, "you", { firm: ["time", "today"] }),
    court = stop("court", "Court hearing", 10 * 60, "you", { firm: ["time", "today"], weight: 3 });
  const today = day([court, lesson]);
  const { day: skipped } = pull(today, "drop", { thing: "lesson" });
  expect(skipped.things.map(({ state }) => state)).toEqual(["on", "off"]);
  expect(problems(skipped, today)).toEqual([]);
  expect(() => pull(today, "drop", { thing: "court" })).toThrow(/today/);
});

test("the evening before is not the hour of the day they plan", () => {
  const { minute: _, ...rest } = day([]);
  delete (rest as Partial<Day>).friend;
  const read = befriended({ ...rest, minute: -3 * 60 }, morning("21:00"));
  expect(read.friend?.hour).toBeUndefined();
  expect(problems(read).map(({ kind }) => kind)).toEqual(["stuck"]);
});

test("a day told at nine in the evening, all of it early, is tomorrow's", () => {
  const empty = day([]);
  delete empty.friend;
  expect(isAnotherDay({ ...empty, minute: 21 * 60 + 5 }, morning("21:00"))).toBe(true);
});

test("what whoever read the day thought of is a whole plan, and a guessed way is no trouble in it", () => {
  const { minute: _, ...rest } = day([]);
  delete (rest as Partial<Day>).friend;
  const read = befriended(
    { ...rest, minute: 0 },
    asFriend(
      JSON.stringify({
        ...{ now: null, people: [], facts: [], away: [], problem: "Your brother has no bed." },
        stops: [
          { n: 1, title: "Work", start: "13:00", end: "16:00", place: "Warehouse", who: "you", fixed: true },
          {
            n: 2,
            title: "Find a bed",
            start: "16:00",
            end: "17:00",
            place: "Hotel",
            who: "you",
            wrong: "There is none.",
          },
        ],
        plans: [
          { says: "Book a room.", steps: [{ n: 2, do: "keep", says: "Book a room" }], open: null },
          { says: "Do nothing.", steps: [], open: null },
        ],
      }),
    )!,
  );
  // Nobody said that the hotel is twenty minutes away.
  expect(problems(read).map(({ kind }) => kind)).toEqual(["stuck"]);
  const ideas = ideasOf(read);
  expect(ideas).toHaveLength(1);
  expect(problems(followed(read, ideas[0]!).day, read)).toEqual([]);
});

test("a way that says what it costs is not put behind one that keeps quiet about it", () => {
  const way = (says: string, open: string | null, wrong: string[] = []) => ({ says, open, wrong, steps: [] });
  const ways = [
    way("Leave the hospice at 9:40 and sign the lease.", null),
    way("Stay with your dad.", "The landlord may not wait."),
    way("Sign it at the hospice.", null, ["Nobody knows if the landlord can come."]),
  ];
  // Whoever looked at all three would tell the second. The third has a fault that the clock found, so it goes last.
  expect(chosenOrder(JSON.stringify({ best: [3, 2, 1], bad: [] }), ways).best).toEqual([1, 0, 2]);
  expect(chosenOrder(JSON.stringify({ best: [2], bad: [{ n: 1 }] }), ways)).toEqual({
    best: [1, 2],
    bad: [0],
  });
});

test("two ways that only differ in words are one, and it is never the one with a fault", () => {
  const way = (says: string, wrong: string[] = []) => ({ says, open: null, wrong, steps: [] });
  const ways = [
    way("Ring Jo."),
    way("Take the late boat."),
    way("Give Jo a ring."),
    way("Call Jo.", ["Jo is at work."]),
  ];
  const written = JSON.stringify({ best: [2, 3, 1, 4], same: [[1, 3, 4], [2]], bad: [] });
  expect(chosenOrder(written, ways).same).toEqual([[2, 0]]);
});

test("whoever a taxi fetches sits in it alone, and you can be at work", () => {
  const fetch = stop("fetch", "Fetch Sipho from the airport", 9 * 60, "you", { stuck: "You are at work" }),
    shift = stop("shift", "Work at the warehouse", 9 * 60, "you", { firm: ["time", "who"] });
  const doers = (says: string) =>
    wayOf(day([fetch, shift]), plan([{ n: 1, do: "ride", says }]))?.wrong.length;
  expect(doers("A taxi fetches Sipho at 9 am and brings him to a hotel near you.")).toBe(0);
  expect(doers("A taxi takes you to fetch Sipho at 9 am.")).toBe(1);
});

test("the cake waits for your train only while you are the one who collects it", () => {
  const train = stop("train", "Train to Salzburg", 16 * 60, "you", { stuck: "It is late" }),
    cake = stop("cake", "Collect the cake", 17 * 60, "you", { after: ["train"], where: "Bakery" });
  const wrong = (more: object[]) =>
    wayOf(
      day([train, cake]),
      plan([{ n: 1, do: "move", start: "17:00", end: "18:00", says: "Take the 5 pm train" }, ...more]),
    )?.wrong.join();
  expect(wrong([{ n: 2, do: "give", who: "Orla", says: "Orla collects the cake" }])).toBe("");
  expect(wrong([{ n: 2, do: "keep", says: "Collect the cake" }])).toContain("Collect the cake");
});

test("a stop that comes back without a car goes by taxi, at its own hour", () => {
  const stuck = "You have no car to get there.",
    haircut = stop("haircut", "Haircut", 11 * 60, "you", {
      place: "salon",
      where: "Salon",
      state: "later",
      stuck,
    }),
    plumber = stop("plumber", "Plumber", 15 * 60, "you", { place: "home", where: "Home" }),
    garage = stop("garage", "Collect the car", 17 * 60, "you", {
      state: "later",
      stuck: "The car is not ready.",
    });
  const before = day([haircut, plumber, garage]);
  const { day: after } = pull(before, "restore", { thing: "haircut" });
  expect(after.things[0]).toMatchObject({ state: "on", start: 11 * 60, ride: "taxi", stuck: null });
  expect(problems(after, before)).toEqual([]);
  expect(() => pull(before, "ride", { thing: "plumber", to: "taxi" })).toThrow(/at home/);
  // A taxi to the garage does not repair it.
  expect(pull(before, "restore", { thing: "garage" }).day.things[2]).toMatchObject({
    stuck: "The car is not ready.",
  });
});

test("once you change what a planner did, nobody is told the planner's words about it", () => {
  const call = stop("call", "Client call", 15 * 60, "you"),
    dentist = stop("dentist", "Dentist", 15 * 60, "you", { place: "other", where: "Dentist" }),
    before = day([call, dentist]);
  const planned = pull(before, "change", {
    ...{ do: "move", thing: "call", start: 16 * 60 + 30, says: "Move the call" },
    tells: [{ to: null, name: "the client", asks: true, text: "Could we do 4:30?" }],
  }).day;
  expect(toTell(before, planned).map(({ says }) => says)).toEqual(["Tell the client: “Could we do 4:30?”"]);
  const start = (now: Day, thing: string, at: number) => pull(now, "move", { thing, start: at }).day;
  // Another hour: they hear of that one.
  const later = toTell(before, start(planned, "call", 17 * 60));
  expect(later.map(({ says }) => says).join()).toMatch(/client.*5 pm/);
  // Back where it was, and the dentist moves: only the dentist hears of it.
  const own = start(start(planned, "call", 15 * 60), "dentist", 17 * 60 + 40);
  expect(toTell(before, own).map(({ who }) => who)).toEqual(["the dentist"]);
});

test("each of the eight begins with their own way, and nobody with one that rests on somebody who said no", () => {
  const ways = [
    { for: "ask", says: "Sipho presents the budget." },
    { for: "home", says: "Orla sits with you at home." },
    { for: "room", says: "Orla sits with you at home." },
  ];
  const eight = beginningsOf(JSON.stringify({ ways }))!,
    begins = (now: Day) => {
      const read = { ...now, friend: { ...now.friend!, eight } };
      return TEMPERS.flatMap((one) => beginningOf(read, one) ?? []);
    };
  expect(begins(day([talk, scan]))).toEqual(["Sipho presents the budget.", "Orla sits with you at home."]);
  expect(begins(day([talk, scan], [no("sipho", talk)]))).toEqual(["Orla sits with you at home."]);
});

test("taking the next flight is no fault of a plan when theirs was cancelled", () => {
  const flight = stop("flight", "Flight to Berlin", 17 * 60, "you", {
    ...{ place: "airport", where: "Airport", firm: ["time"], stuck: "Your flight was cancelled." },
  });
  const next = plan([{ n: 1, do: "move", start: "20:00", end: "21:30", says: "Take the flight at 8 pm" }]);
  expect(wayOf(day([flight]), next)?.wrong).toEqual([]);
});

const call = stop("call", "Interview on Zoom", 14 * 60, "you", { stuck: "The plumber comes then." }),
  plumber = stop("plumber", "Plumber comes", 14 * 60, "you", {
    firm: ["time"],
    stuck: "You are in the interview.",
  }),
  school = stop("school", "Pick up Sam", 16 * 60, "you", { firm: ["time", "place"], where: "School" });

test("when all of them count on the same person, some look again for the day on which that person says no", () => {
  const before = day([call, plumber, school]);
  const ask = [{ to: "Orla", asks: true, text: "Could you let the plumber in at 2?" }];
  const theirs = wayOf(
    before,
    plan([{ n: 2, do: "give", who: "Orla", says: "Orla lets the plumber in." }], ask),
  )!;
  const again = spares(before, Array(8).fill(theirs));
  expect(again.map(({ isIf }) => isIf)).toEqual([true, false, false]);
  expect(again.every(({ at }) => at > 0)).toBe(true);
  expect(again[0]!.told).toContain("If Orla can’t, ");
  // At 3 the interview would end when Sam already waits, twenty minutes away.
  expect(again[0]!.told).toContain(
    "“Interview on Zoom” at 12:30 pm or at 5:30 pm; “Plumber comes” at 12:30 pm or at 5:30 pm",
  );
});

test("nobody looks again while there is enough to choose from", () => {
  const before = day([call, plumber, school]),
    way = (step: object) => wayOf(before, plan([{ says: "It moves.", ...step }]), true);
  const three = [
    way({ n: 2, do: "give", who: "Orla" }),
    way({ n: 1, do: "move", start: "12:00", end: "13:00" }),
    way({ n: 2, do: "later" }),
  ];
  expect(three.map((one) => one?.wrong)).toEqual([[], [], []]);
  expect(spares(before, [...three, ...three])).toEqual([]);
  expect(spares(before, [three[0]!, three[0]!, three[1]!]).length).toBeGreaterThan(0);
});

test("a way for when somebody says no is never the one that is told first", () => {
  const before = day([call, plumber, school]),
    way = wayOf(before, plan([{ n: 2, do: "later", says: "The plumber waits." }]), true)!;
  const written = JSON.stringify({ best: [2, 1, 3], same: [[2, 3]], bad: [] });
  expect(chosenOrder(written, [way, way, way], [1])).toEqual({ best: [0, 2, 1], bad: [], same: [[2, 1]] });
});

test("whoever sits with the children stays until they are back from the theatre", () => {
  const before = day([
    stop("sitter", "Babysitter", 18 * 60 + 30, "you", { stuck: "The babysitter cancelled." }),
    stop("dinner", "Dinner with friends", 19 * 60 + 30, "you", { place: "food", where: "Restaurant" }),
    stop("theatre", "Theatre", 21 * 60, "you", { place: "stage", where: "Theatre" }),
  ]);
  const until = (end?: string) =>
    wayOf(
      before,
      plan([
        { n: 1, do: "give", who: "Orla", says: "Orla babysits.", ...(end ? { start: "18:30", end } : {}) },
      ]),
    )?.wrong;
  expect(until()?.join()).toContain("“Babysitter” ends at 7:30 pm, and they are out until 10 pm.");
  expect(until("22:30")).toEqual([]);
});

test("a taxi to another town is not quicker than the train that it stands for", () => {
  const before = day([
    stop("train", "Train to Leeds", 10 * 60, "you", {
      ...{ place: "station", where: "Station", firm: ["time"], stuck: "The train is cancelled." },
    }),
    stop("wedding", "Wedding", 14 * 60, "you", { firm: ["time"], where: "Leeds" }),
  ]);
  const taxi = (says: string) => wayOf(before, plan([{ n: 1, do: "ride", says }]))?.wrong;
  expect(taxi("Take a taxi at 1:15 pm, about 20 minutes.")?.join()).toContain(
    "“Train to Leeds” takes 60 minutes, and by road it is never 20.",
  );
  expect(taxi("Take a taxi to Leeds right away.")).toEqual([]);
  expect(taxi("Take a taxi at 10 am, about 90 minutes.")).toEqual([]);
});

test("an end that they say themselves is on the day, also when whoever read it forgot to write it down", () => {
  const call = stop("client-call", "Client call", 15 * 60, "you", { place: "online", where: "Online" }),
    lunch = stop("lunch", "Lunch with Nina", 13 * 60, "you");
  const today = day([lunch, call]);
  /** Read again, and the hours are the old ones. */
  const endsAt = (said: string, end = "16:00") => {
    const read = asFriend(
      JSON.stringify({
        ...{ now: null, people: [], facts: [], away: [], plans: [], problem: "The call runs until 6 pm." },
        stops: [
          { n: 1, title: "Lunch with Nina", start: "13:00", end: "14:00", who: "you" },
          { n: 2, title: "Client call", start: "15:00", end, kind: "online", who: "you" },
        ],
      }),
    )!;
    return befriended(today, withEnds(today, read, said)).things.map((one) => one.end / 60);
  };
  expect(endsAt("The client call now runs from 3 pm until 6 pm. The shop closes at 6 pm.")).toEqual([14, 18]);
  expect(endsAt("My client call has been extended to 5:30")).toEqual([14, 17.5]);
  // Whoever read it thought of another end, or nobody said it for sure, or it is about something else.
  expect(endsAt("The client call now runs from 3 pm until 6 pm.", "17:45")).toEqual([14, 17.75]);
  expect(endsAt("If the client call runs until 6, I miss the shop.")).toEqual([14, 16]);
  expect(endsAt("The client call might go on until 6.")).toEqual([14, 16]);
  expect(endsAt("The match runs until 6 pm.")).toEqual([14, 16]);
});

test("the hour of a cancelled train is no guess for the road, and an interview changes only if they agree", () => {
  const train = stop("train", "Train to Leeds", 9 * 60, "you", {
      ...{ place: "station", where: "Station", firm: ["time"], stuck: "The train is cancelled." },
    }),
    interview = stop("interview", "Job interview", 11 * 60, "you", { firm: ["time"], where: "Leeds" });
  const before = day([train, interview]);
  const way = (step: object, messages: object[] = [], open: string | null = null) =>
    wayOf(before, JSON.stringify({ says: "A way out.", steps: [step], open, messages }))!;
  expect(way({ n: 1, do: "ride", says: "Take a taxi to Leeds, about 1 hour." }).wrong).toHaveLength(1);
  expect(way({ n: 1, do: "ride", says: "Take a taxi to Leeds, about an hour." }).wrong).toHaveLength(1);
  const online = { n: 2, do: "online", says: "You join the interview online." };
  const { open, steps } = way(online);
  expect(open).toBe("“Job interview” changes only if they agree. Ask them first.");
  // It stands on the day too, for whoever opens the plan.
  expect(steps[0]?.way?.open).toBe(open);
  expect(way(online, [{ to: "the company", asks: true, text: "Could we do it online?" }]).open).toBeNull();
  expect(way(online, [], "They have to say yes to that.").open).toBe("They have to say yes to that.");
  expect(way({ n: 1, do: "ride", says: "Take a taxi to Leeds right away." }).open).toBeNull();
});

test("when somebody says no to another hour, the plan for that does not move it to yet another one", () => {
  const talk = stop("talk", "Client presentation", 18 * 60, "you"),
    evening = stop("evening", "Parents evening", 18 * 60, "you", { place: "school", where: "School" });
  const before = day([talk, evening]),
    earlier = (start: string, asks: boolean) =>
      wayOf(
        before,
        plan(
          [{ n: 1, do: "move", start, says: "Give the presentation earlier." }],
          asks ? [{ to: "Sipho", asks, text: "Could I give it earlier?" }] : [],
        ),
        true,
      )!;
  const [first] = spares(before, Array(8).fill(earlier("16:00", true)));
  expect(first!.told).toContain("“Client presentation” stays at 6 pm then.");
  expect(movedAnyway(before, first!, earlier("16:30", false)).join()).toContain("stays at 6 pm");
  const later = wayOf(before, plan([{ n: 2, do: "later", says: "Parents evening waits." }]), true)!;
  expect(movedAnyway(before, first!, later)).toEqual([]);
});

test("whoever moves lunch too has another way out, and half an hour on either side has not", () => {
  const talk = stop("talk", "Client presentation", 15 * 60, "you"),
    errand = stop("errand", "Collect the suit", 15 * 60, "you", { where: "Shop" }),
    lunch = stop("lunch", "Lunch with Orla", 12 * 60, "you", { with: ["orla"], where: "Cafe" });
  const before = day([lunch, talk, errand]),
    made = (...steps: [number, string][]) =>
      wayOf(before, plan(steps.map(([n, start]) => ({ n, do: "move", start, says: `At ${start}.` }))), true)!,
    after = (way: ReturnType<typeof made>) => followed(before, way.steps).day;
  const alone = made([3, "17:00"]),
    sooner = made([3, "16:40"]),
    withLunch = made([3, "17:00"], [1, "11:00"]);
  expect(isSameWay(before, after(alone), after(sooner))).toBe(true);
  expect(isSameWay(before, after(alone), after(withLunch))).toBe(false);
  // Those are two ways and not three, so somebody looks again.
  expect(spares(before, [alone, sooner, withLunch, alone]).length).toBeGreaterThan(0);
});

test("nobody asks for an interview at 10:18, unless that is the hour they wrote themselves", () => {
  const before = day([
      stop("talk", "Interview", 15 * 60, "you"),
      stop("train", "Train", 17 * 60 + 18, "you"),
    ]),
    at = (n: number, start: string, end: string, says: string) =>
      wayOf(
        before,
        JSON.stringify({ says, open: null, messages: [], steps: [{ n, do: "move", start, end, says }] }),
        true,
      )!;
  const [step] = at(1, "10:18", "11:18", "Do the interview at 10:18 am instead of 3 pm").steps;
  expect([step!.start, step!.end, step!.says]).toEqual([
    620,
    680,
    "Do the interview at 10:20 am instead of 3 pm.",
  ]);
  expect(at(1, "10:58", "11:58", "Do it at 10:58 am").says).toBe("Do it at 11 am");
  expect(at(1, "17:18", "18:18", "Do it at 5:18 pm").steps[0]!.start).toBe(17 * 60 + 18);
});

test("your boss is written small in the middle of a sentence", () => {
  const before = { ...day([talk, scan]), people: [person("you", "You", "you"), person("boss", "Your boss")] };
  const says = "Your boss hears it from you, so ask Your boss first";
  const way = wayOf(before, plan([{ n: 2, do: "later", says }]), true)!;
  expect(way.steps[0]!.says).toBe("Your boss hears it from you, so ask your boss first.");
});

test("nobody is home by 11:20 while the haircut runs until noon", () => {
  const cut = stop("cut", "Haircut", 11 * 60, "you", { place: "salon", where: "Salon" }),
    lunch = stop("lunch", "Lunch with Orla", 13 * 60, "you", { with: ["orla"], where: "Cafe" });
  const before = day([cut, lunch]),
    said = (says: string, more: object = {}) =>
      wayOf(
        before,
        plan([
          { n: 1, do: "keep", says, ...more },
          { n: 2, do: "later", says: "Lunch waits." },
        ]),
        true,
      )!.wrong.join();
  expect(said("Leave the haircut at 11 am so you are home by 11:20 am")).toContain(
    "nobody is back by 11:20 am",
  );
  expect(said("Have the haircut at 11 am and be home by 12:20 pm")).toBe("");
  expect(said("Have a short haircut and be home by 11:50 am", { do: "shorter", end: "11:30" })).toBe("");
});

test("the dentist is on the list when the plan gives them another hour and has forgotten to say so", () => {
  const before = day([
      stop("teeth", "Dentist", 10 * 60 + 30, "you", { place: "clinic", where: "Dentist" }),
      talk,
    ]),
    move = { n: 1, do: "move", start: "09:00", end: "10:00", says: "See the dentist at 9 am." };
  const heard = (messages: object[]) =>
    toTell(before, followed(before, wayOf(before, plan([move], messages), true)!.steps).day).map(
      ({ who }) => who,
    );
  expect(heard([])).toEqual(["the dentist"]);
  expect(heard([{ to: "The dentist", asks: true, text: "Could I come at 9?" }])).toHaveLength(1);
});

test("a message for the dentist is none for the client, who gets another hour as well", () => {
  const before = day([
      stop("teeth", "Dentist", 10 * 60 + 30, "you", { place: "clinic", where: "Dentist" }),
      stop("show", "Client presentation", 15 * 60, "you", { place: "work", where: "Work" }),
    ]),
    steps = [
      { n: 1, do: "move", start: "09:00", end: "10:00", says: "See the dentist at 9 am." },
      { n: 2, do: "move", start: "16:00", end: "17:00", says: "Give the presentation at 4 pm." },
    ];
  const heard = (messages: object[]) =>
    toTell(before, followed(before, wayOf(before, plan(steps, messages), true)!.steps).day)
      .map(({ who }) => who.toLowerCase())
      .toSorted();
  const dentist = { to: "The dentist", asks: true, text: "Could I come at 9?" };
  expect(heard([dentist])).toEqual(["the client", "the dentist"]);
  expect(heard([dentist, { to: "The client", asks: true, text: "Could we start at 4?" }])).toHaveLength(2);
});
