// What a model wrote down of somebody's words becomes a day. The answers here are the kind that models really give.
import { describe, expect, it } from "vitest";
import {
  amiss,
  applyShock,
  arriveLate,
  asPlanned,
  canItMove,
  changedBy,
  choiceIn,
  fullerOf,
  LeverError,
  loose,
  problems,
  pull,
  read,
  settle,
} from "../src/index.ts";
import type { Day, Settled, Told, ToldNews, ToldThing, ToldWish } from "../src/index.ts";

const EIGHT = 8 * 60,
  at = (hour: number, minute = 0) => hour * 60 + minute;
const NOTHING_TOLD = { right: [], helps: [], hours: [], works: [], times: [], opens: [], drops: [] };
const dayOf = (text: string): Day => read(text, { minute: EIGHT }).day;
const thing = (said: string, title: string, more: Partial<ToldThing> = {}): ToldThing => ({
  ...{ key: title.toLowerCase().replaceAll(" ", "-"), said, title, place: "other" },
  ...more,
});
const news = (what: ToldNews["what"], said: string, more: Partial<ToldNews> = {}): ToldNews => ({
  ...{ what, said, why: said },
  ...more,
});
const hear = (day: Day, text: string, given: Partial<Told>, isTrouble = true) => {
  const told: Told = { people: [], things: [], news: [], questions: [], ...given };
  return settle(day, text, told, amiss(day, text, told, isTrouble), isTrouble);
};
const after = (day: Day, { people, things, travel, shock }: Settled): Day => {
  const all = {
    ...day,
    people: [...day.people, ...people],
    things: [...day.things, ...things],
    travel: travel ?? day.travel,
  };
  return shock ? applyShock(all, shock) : all;
};
const titled = (day: Day, title: RegExp) => day.things.find((one) => title.test(one.title));
const no = (day: Day, name: string, args: object): string => {
  try {
    pull(day, name, args);
  } catch (error) {
    expect(error).toBeInstanceOf(LeverError);
    return (error as LeverError).message;
  }
  return "It worked";
};

describe("nothing gets on the day that nobody said, and nothing they said is lost in silence", () => {
  const EMPTY = dayOf("");
  it("leaves out a thing with words that are not theirs", () => {
    const text = "dentist at 11";
    const { things } = hear(
      EMPTY,
      text,
      {
        things: [
          thing("dentist at 11", "Dentist", { start: "11:00", place: "clinic" }),
          thing("yoga at noon", "Yoga", { start: "12:00", place: "gym" }),
        ],
      },
      false,
    );
    expect(things.map(({ title }) => title)).toEqual(["Dentist"]);
  });
  it("asks when a thing is, and does not take an hour that nobody said", () => {
    const { things, questions, unsure } = hear(
      EMPTY,
      "dentist at 11, call the bank",
      {
        things: [
          thing("dentist at 11", "Dentist", { start: "11:00", place: "clinic" }),
          thing("call the bank", "Call the bank", { start: "14:00", place: "online" }),
        ],
      },
      false,
    );
    expect(things.map(({ title }) => title)).toEqual(["Dentist"]);
    expect(questions).toMatchObject([{ kind: "when", about: "Call the bank" }]);
    expect(questions[0]!.answers.length).toBeGreaterThan(1);
    expect(unsure).toEqual([]);
  });
  it("does not open the shop at nine in the evening because the reader took the whole day for a night", () => {
    const { things } = hear(
      EMPTY,
      "bake from 5 to 9, open the shop 9 to 2, deliver the cake at 3",
      {
        things: [
          thing("bake from 5 to 9", "Bake", { place: "home", start: "17:00", end: "21:00" }),
          thing("open the shop 9 to 2", "Open the shop", { place: "work", start: "21:00", end: "26:00" }),
          thing("deliver the cake at 3", "Deliver the cake", { start: "27:00" }),
        ],
      },
      false,
    );
    expect(things.map(({ start }) => start)).toEqual([at(5), at(9), at(15)]);
  });
  it("says which words it did not understand when the reader left them out", () => {
    const { unsure } = hear(
      EMPTY,
      "dentist at 11, then the frobnicator with Priya at 4",
      { things: [thing("dentist at 11", "Dentist", { start: "11:00", place: "clinic" })] },
      false,
    );
    expect(unsure.join(" ")).toMatch(/Priya at 4/);
  });
  it("does not make an evening of a morning that is over", () => {
    const text = "gym 7, work 9 to 5. overslept till 7:30";
    const { shock } = hear(
      EMPTY,
      text,
      {
        things: [
          thing("gym 7", "Gym", { place: "gym", start: "7:00" }),
          thing("work 9 to 5", "Work", { place: "work", start: "9:00", end: "17:00" }),
        ],
        news: [news("cannot", "overslept till 7:30", { until: "7:30" })],
      },
      false,
    );
    expect(shock?.blocks).toMatchObject([{ who: "you", from: at(7), until: at(7, 30) }]);
  });
  it("says so when a trouble changes nothing", () => {
    const { shock, unsure } = hear(dayOf("dentist at 11, gym at 5"), "the boiler is acting up", {
      news: [news("nothing", "the boiler is acting up")],
    });
    expect(shock).toBeNull();
    expect(unsure.length).toBeGreaterThan(0);
  });
});

describe("two things nobody moves", () => {
  const COURT = "court hearing at 10, statistics exam at 2, dinner with Ana at 7";
  const MOVED = news("newTime", "The court moved my hearing to 2 pm", {
    things: ["court-hearing"],
    from: "14:00",
  });
  const clash = (day: Day) => {
    const { key } = titled(day, /hearing/i)!;
    return after(day, hear(day, MOVED.said, { news: [{ ...MOVED, things: [key] }] }));
  };
  it("are not moved, and the day says that you have to choose", () => {
    const day = clash(dayOf(COURT));
    expect(choiceIn(day)).toMatchObject({
      things: expect.arrayContaining([titled(day, /hearing/i)!.key, titled(day, /exam/i)!.key]),
      says: expect.stringMatching(/^This day can't be saved as it is\..*court hearing.*statistics exam/),
    });
    for (const { key } of [titled(day, /hearing/i)!, titled(day, /exam/i)!])
      expect(no(day, "move", { thing: key, start: at(17) })).toMatch(/fixed/);
  });
  it("are asked about once, unless they said that it can't move, and can move when they say so", () => {
    const day = clash(dayOf(COURT)),
      question = canItMove(day, MOVED.said)!;
    expect(question.answers.map(({ says }) => says)).toEqual(["No", "Yes"]);
    expect(canItMove(day, `${MOVED.said} and I can't miss either`)).toBeNull();
    const free = {
      ...day,
      things: day.things.map((one) => (one.key === question.thing ? loose(one) : one)),
    };
    expect(choiceIn(free)).toBeNull();
    expect(no(free, "move", { thing: question.thing, start: at(17) })).toBe("It worked");
  });
});

it.each([
  ["court date at 9, lunch with Ana at 1", "I will be an hour late", at(10)],
  ["exam at 9", "I can't get there before 9:30", at(9, 30)],
  // Over by then, never there at all, and a plane does not wait.
  ["court date at 9", "I will be three hours late", null],
  ["wedding at 11", "I'm ill", null],
  ["flight to Rome at 9", "I will be an hour late", null],
])("%s. %s: you can still be at the rest of it, from %s", (text, trouble, from) => {
  const { day, shock } = read(`${text}. ${trouble}`, { minute: at(7) }),
    broken = applyShock(day, shock!),
    { key, end } = broken.things.find(({ start }) => start >= at(9))!;
  const late = arriveLate(broken, key);
  if (from === null) return expect(late).toBeNull();
  expect(late!.things.find((one) => one.key === key)).toMatchObject({ start: from, end, state: "on" });
  expect(problems(late!, late!)).toEqual([]);
  // Nobody goes later than they have to.
  expect(arriveLate(late!, key)).toBeNull();
});

it("somebody who has to be somewhere is driven there in time, and by nobody else when it has to be you", () => {
  const day = dayOf("Knee surgery at the hospital at 9, dinner at 7. Nora can help");
  const text = "My mum has to be at the airport at 10";
  const drive = (more: string) =>
    after(
      day,
      hear(day, text + more, {
        people: [{ name: "Mum", role: "adult", side: "home" }],
        things: [
          thing(text, "Drive Mum to the airport", { start: "10:00", with: ["Mum"], place: "airport" }),
        ],
        // The model takes "the only one who can drive her" for a lost car now and then.
        news: more ? [news("noRide", more.trim(), { things: ["drive-mum-to-the-airport"] })] : [],
      }),
    );
  const alone = drive(" and I'm the only one who can drive her"),
    shared = drive("");
  expect(titled(alone, /airport/)).toMatchObject({ end: at(10), stuck: null });
  expect(choiceIn(alone)?.says).toMatch(/nobody can go for you/);
  expect(choiceIn(shared)).toBeNull();
});

describe("you can't drive", () => {
  const typed = "Physio at 11, my grandson Theo comes over at 1, choir at 6",
    text = "I sprained my ankle and can't drive";
  const day = after(
    dayOf(""),
    hear(
      dayOf(""),
      typed,
      {
        people: [{ name: "Theo", role: "child", side: "home" }],
        things: [
          thing("Physio at 11", "Physio", { start: "11:00", place: "clinic" }),
          thing("my grandson Theo comes over at 1", "Theo comes over", {
            ...{ start: "13:00", place: "home", with: ["Theo"] },
          }),
          thing("choir at 6", "Choir", { start: "18:00" }),
        ],
      },
      false,
    ),
  );
  const hurt = after(
    day,
    hear(day, text, { news: [news("noRide", text, { things: day.things.map(({ key }) => key) })] }),
  );
  const stuck = hurt.things.filter((one) => one.stuck !== null).map(({ title }) => title);
  it("stops what is away from home, and not who comes to you", () => {
    expect(stuck.join()).toMatch(/Physio.*Choir/);
    expect(stuck.join()).not.toMatch(/Theo/);
  });
  it("is solved by a taxi, and not by another time", () => {
    const { key, title } = titled(hurt, /physio/i)!;
    expect(no(hurt, "move", { thing: key, start: at(15) })).not.toBe("It worked");
    const { day: there } = pull(hurt, "ride", { thing: key, to: "taxi" });
    const about = (one: Day) => problems(one).filter(({ things }) => things.includes(key));
    expect(about(hurt).length, title).toBeGreaterThan(0);
    expect(about(there)).toEqual([]);
  });
});

it("when the sitter cancels you look after the children from when the sitter would have come, and the sitter does not help", () => {
  const day = dayOf(
    "Work 9 to 5, pick up the twins at 5:30, dinner with Marco at 7:30, the babysitter comes at 7",
  );
  const text = "The babysitter just cancelled for tonight";
  const now = after(day, hear(day, text, { news: [news("minding", text, { with: ["the twins"] })] }));
  const minding = titled(now, /look after/i)!;
  expect(minding.start).toBeGreaterThanOrEqual(at(19));
  expect(titled(now, /babysitter/i)?.state).toBe("off");
  const sitter = now.people.find(({ name }) => /sitter/i.test(name))!;
  const { day: asked } = pull(now, "hand", { thing: minding.key, to: sitter.key });
  expect(problems(asked).some(({ things }) => things.includes(minding.key))).toBe(true);
});

describe("what went wrong is never made to fit", () => {
  const wrongAt = (day: Day) => problems(day).flatMap(({ things }) => things);
  it("whoever waits in from 11 to 4 is at home all that time, also while there is a lunch", () => {
    const day = dayOf("lunch with Greta at 12:30, passport office at 3"),
      text = "waiting in for the gas engineer, any time from 11 to 4";
    const now = after(
      day,
      hear(day, text, {
        things: [thing(text, "Gas engineer", { start: "11:00", end: "16:00", place: "home" })],
      }),
    );
    const waits = now.things.filter(({ title }) => /gas engineer/i.test(title));
    expect(waits.map(({ start, end }) => [start, end])).toEqual([[at(11), at(16)]]);
    expect(wrongAt(now)).toContain(waits[0]!.key);
  });
  it("a nursery that closes at one is a child to fetch at one, and to be with after that", () => {
    const day = dayOf("client meeting at 2, pick up Ada from nursery at 5:15"),
      text = "nursery is closing at 1 today";
    const { key } = titled(day, /ada/i)!;
    const now = after(day, hear(day, text, { news: [news("off", text, { things: [key], until: "13:00" })] }));
    expect(titled(now, /pick up/i)).toMatchObject({ start: at(13), state: "on", stuck: null });
    expect(titled(now, /look after/i)!.end).toBeGreaterThan(at(14));
    expect(wrongAt(now)).toContain(titled(now, /client/i)!.key);
  });
  it("not being out before three is when it ends", () => {
    const day = dayOf("workshop 8 to 1, clinic 2 to 5"),
      text = "the workshop is overrunning, I won't be out before 3";
    const { key } = titled(day, /workshop/i)!;
    const now = after(
      day,
      hear(day, text, { news: [news("newTime", text, { things: [key], until: "15:00" })] }),
    );
    expect(titled(now, /workshop/i)).toMatchObject({ start: at(8), end: at(15) });
  });
  it("nothing ends earlier because something overruns", () => {
    const day = dayOf("workshop 8 to 1, clinic 2 to 5"),
      text = "the last one is overrunning, I won't be out before 3";
    const { shock, unsure } = hear(day, text, {
      news: [news("newTime", text, { things: [titled(day, /clinic/i)!.key], until: "15:00" })],
    });
    expect(shock).toBeNull();
    expect(unsure.join()).toMatch(/overrunning/);
  });
  it("an hour that is in no thing is said", () => {
    const text = "waiting in for the gas engineer, any time from 11 to 4";
    const { unsure } = hear(dayOf("lunch with Greta at 12:30"), text, {
      things: [thing(text, "Gas engineer", { start: "11:00", place: "home" })],
    });
    expect(unsure.join()).toMatch(/11 to 4/);
  });
  it("a new time for the wrong thing changes nothing, and is said", () => {
    const day = dayOf("ceiling at Hughes 8 to 12, quote in Barnet at 1"),
      text = "the Hughes job won't be done till 3";
    const { shock, unsure } = hear(day, text, {
      news: [news("newTime", text, { things: [titled(day, /quote/i)!.key], until: "15:00" })],
    });
    expect(shock).toBeNull();
    expect(unsure.join()).toMatch(/Hughes/);
  });
});

describe("what they ask of every plan is a wish, and held against their words like everything else", () => {
  const day = dayOf("dentist at 11, lunch with Dad at 1, pitch at 3");
  const wish = (said: string, more: Partial<ToldWish>): ToldWish => ({ said, what: "home", ...more });
  it("an evening is an evening, whichever nine the reader wrote down", () => {
    const text = "have to be home 9 at the latest";
    const { wishes, unsure } = hear(day, text, { wishes: [wish(text, { from: "9:00" })] });
    expect(wishes).toEqual([{ kind: "home", from: at(21) }]);
    expect(unsure).toEqual([]);
  });
  it("asks who her is, and puts nobody of that name on the day", () => {
    const { people, questions } = hear(day, "not her again", {
      people: [{ name: "her", role: "adult", side: "home" }],
      questions: [
        {
          about: "not her again",
          asks: "Who do you want to leave alone?",
          answers: ["Dad", "Ann"].map((who) => ({
            says: who,
            wishes: [wish("not her again", { what: "spare", who })],
          })),
        },
      ],
    });
    expect(people.map(({ name }) => name).join()).not.toMatch(/her/i);
    expect(questions).toHaveLength(1);
  });
  it("news about somebody of the day is not lost behind a wish", () => {
    const { shock, unsure } = hear(day, "Dad is off sick now. I'd like to be home by 5", {
      news: [news("nothing", "Dad is off sick now", { who: "Dad" })],
      wishes: [wish("I'd like to be home by 5", { from: "17:00" })],
    });
    expect(shock).toBeNull();
    expect(unsure.join()).toMatch(/Dad is off sick now/);
  });
  it("an hour that nobody said is no wish", () => {
    const text = "I want to be home early";
    const { wishes, unsure } = hear(day, text, { wishes: [wish(text, { from: "16:40" })] });
    expect(wishes).toBeUndefined();
    expect(unsure.join()).toContain(text);
  });
  it("whoever is not on the day is not put there to be left alone", () => {
    const text = "don't ask Karen",
      people = [{ name: "Karen", role: "adult", side: "work" } as const];
    const heard = hear(day, text, { people, wishes: [wish(text, { what: "spare", who: "Karen" })] });
    expect(heard).toMatchObject({ people: [], unsure: [expect.stringContaining("Nobody called Karen")] });
    expect(heard.wishes).toBeUndefined();
  });
  it("a question that no answer to would change anything is not asked", () => {
    const text = "make it nicer",
      answers = [{ says: "The morning" }, { says: "The evening" }];
    const heard = hear(day, text, { questions: [{ about: text, asks: "What should be nicer?", answers }] });
    expect(heard.questions).toEqual([]);
    expect(heard.unsure).toEqual(['I did not understand "make it nicer".']);
  });
});

describe("the times that are offered for a thing without one", () => {
  const text = "dentist 11, dinner 7:30, groceries, pharmacy";
  const { things, questions } = hear(
    dayOf(""),
    text,
    {
      things: [
        thing("dentist 11", "Dentist", { start: "11:00", place: "clinic" }),
        thing("dinner 7:30", "Dinner", { start: "19:30", place: "food" }),
        thing("groceries", "Groceries", { place: "shop" }),
        thing("pharmacy", "Pharmacy", { place: "shop" }),
      ],
    },
    false,
  );
  const day: Day = { ...dayOf(""), things };
  it("fit the day, each one of them", () => {
    expect(questions.map(({ about }) => about)).toEqual(["Groceries", "Pharmacy"]);
    for (const { answers } of questions) {
      expect(answers.length).toBeGreaterThan(1);
      for (const { says, does } of answers) expect(problems(applyShock(day, does.shock!)), says).toEqual([]);
    }
  });
  it("fit each other when somebody taps the first of every question", () => {
    const tapped = questions.reduce((now, { answers }) => applyShock(now, answers[0]!.does.shock!), day);
    expect(tapped.things).toHaveLength(4);
    expect(problems(tapped)).toEqual([]);
  });
});

it("a car that is ready at six is fetched at six, and was still dropped off before noon", () => {
  const day = dayOf("drop the car at the garage before noon, dentist at 2, recital at 7"),
    said = "the car won't be ready til 6",
    dropped = titled(day, /drop/i)!;
  // Models stretch the drop-off to six. Then the dentist and the recital look broken.
  const now = after(
    day,
    hear(day, `the garage says ${said}`, {
      news: [news("newTime", said, { things: [dropped.key], from: "11:30", until: "18:00" })],
    }),
  );
  expect(titled(now, /drop/i)).toMatchObject({ start: dropped.start, end: dropped.end });
  expect(titled(now, /pick up/i)).toMatchObject({ title: "Pick up the car", start: at(18) });
  expect(problems(now)).toEqual([]);
});

it("a match that moves takes as long as before, unless they say when it ends", () => {
  const day = dayOf("football match 11:30 to 12:30, dinner at 7"),
    { key } = titled(day, /match/i)!;
  const moved = (said: string) =>
    titled(
      after(
        day,
        // Models write the old end down as if somebody had said it.
        hear(day, said, { news: [news("newTime", said, { things: [key], from: "10:00", until: "12:30" })] }),
      ),
      /match/i,
    );
  expect(moved("The match moved to 10.")).toMatchObject({ start: at(10), end: at(11) });
  expect(moved("The match is 10 to 12:30 now")).toMatchObject({ start: at(10), end: at(12, 30) });
  expect(moved("The match starts at 10 and still ends when it did")).toMatchObject({ end: at(12, 30) });
});

it("puts a thing back at the hours that were planned when the reader wrote down the new ones", () => {
  const text = "Work from 9 to 5, dinner with Sam at 7 pm. I have to work late, until 7";
  const late = news("newTime", "I have to work late, until 7", { things: ["work"], until: "19:00" });
  const work = thing("Work from 9 to 5, I have to work late, until 7", "Work", {
    ...{ place: "work", start: "09:00", end: "19:00" },
  });
  const dinner = thing("dinner with Sam at 7 pm", "Dinner with Sam", {
    place: "food",
    start: "19:00",
    with: ["Sam"],
  });
  const sam = { name: "Sam", role: "adult", side: "home" } as const;
  const told: Told = { people: [sam], things: [work, dinner], news: [late], questions: [] };
  const planned = asPlanned(dayOf(""), text, told, false);
  expect(planned.things[0]).toMatchObject({ said: "Work from 9 to 5", start: "9:00", end: "17:00" });
  expect(amiss(dayOf(""), text, planned, false)).toEqual([]);
  expect(titled(after(dayOf(""), hear(dayOf(""), text, planned, false)), /^Work/)).toMatchObject({
    end: at(19),
  });
  // What nobody said twice stays the way it was written down.
  const right = { ...told, things: [{ ...work, said: "Work from 9 to 5", end: "17:00" }, dinner] };
  expect(asPlanned(dayOf(""), text, right, false)).toEqual(right);
});

it("gets nobody out of bed when tomorrow goes wrong the evening before", () => {
  const { day } = read("Lunch with Sam at 1, pick up Leo from school at 3:30", { minute: -180 });
  const fever = "Leo has a fever, school wants me to get Leo now";
  const ill = news("needed", fever, { with: ["Leo"], place: "school" });
  const broken = after(day, hear(day, fever, { news: [ill] }));
  expect(titled(broken, /^Pick up Leo/)).toMatchObject({ start: at(8, 30) });
  expect(titled(broken, /^Look after Leo/)!.start).toBeGreaterThan(at(8, 30));
  const fell = "Mum fell over and needs me now";
  const mum = { name: "Mum", role: "adult", side: "home" } as const;
  const hurt = hear(day, fell, { people: [mum], news: [news("needed", fell, { with: ["Mum"] })] });
  expect(titled(after(day, hurt), /^Be with Mum/)).toMatchObject({ start: at(8) });
});

it("does not keep you from driving when it is somebody else who must not", () => {
  const day = dayOf("Lunch with Dad at 1, gym at 6");
  const wish = (said: string) =>
    hear(day, said, { wishes: [{ what: "noDriving", said }] satisfies ToldWish[] });
  const his = wish("Dad must not drive");
  expect(his.wishes ?? []).toEqual([]);
  expect(his.unsure.join(" ")).toMatch(/Dad from driving/);
  expect(wish("I would rather not drive to Dad").wishes).toEqual([{ kind: "drive" }]);
});

describe("words of people on a bad morning", () => {
  it("fetches nobody at a quarter past eight when it is half past nine", () => {
    const text = "I'm on shift at the cafe til 3, nursery rang and I have to collect Bo by 11";
    const now = { ...dayOf(""), minute: at(9, 30) };
    const day = hear(
      now,
      text,
      {
        people: [{ name: "Bo", role: "child", side: "home" }],
        things: [
          // They copied the wrong words for it, and the day says it all the same.
          thing("the cafe", "Work at the cafe", { place: "work", end: "15:00" }),
          thing("I have to collect Bo by 11", "Pick up Bo from nursery", {
            ...{ place: "school", with: ["Bo"], by: "11:00" },
          }),
        ],
      },
      false,
    );
    const shift = day.things.find(({ title }) => /cafe/i.test(title)),
      bo = day.things.find(({ title }) => /Bo/.test(title))!;
    expect(shift).toMatchObject({ start: at(9, 30), end: at(15) });
    expect(bo.start).toBeGreaterThanOrEqual(at(9, 30));
    expect(bo.end).toBeLessThanOrEqual(at(11));
  });

  it("does not fetch an ill child a second time, and knows what the clock says", () => {
    const text =
      "ok its 9.30 and today went wrong. i get bo from nursery by 5.30. nursery rang, bo has a temperature, i have to collect him by 11";
    const now = { ...dayOf(""), minute: at(9, 30) },
      bo = (said: string, title: string, by: string) =>
        thing(said, title, { place: "school", with: ["Bo"], by });
    const told: Told = {
      people: [{ name: "Bo", role: "child", side: "home" }],
      things: [
        bo("i get bo from nursery by 5.30", "Pick up Bo from nursery", "17:30"),
        bo("i have to collect him by 11", "Collect Bo from nursery", "11:00"),
      ],
      news: [news("nothing", "bo has a temperature")],
      questions: [],
    };
    const planned = asPlanned(now, text, told, false);
    expect(planned.things.map(({ by }) => by)).toEqual(["11:00"]);
    expect(hear(now, text, planned, false).unsure.join(" ")).not.toMatch(/9[.:]30/);
  });

  it("asks again when you have to be at the house at eleven and that is nowhere on the day", () => {
    const text =
      "Shift at the library 10:30 to 12:30. The garage tows my car at 11 and I have to be at the house";
    const shift = thing("Shift at the library 10:30 to 12:30", "Shift", { start: "10:30", end: "12:30" }),
      tow = thing("The garage tows my car at 11", "Tow truck", { place: "home", start: "11:00" }),
      gone = news("noRide", "The garage tows my car at 11 and I have to be at the house", {
        ...{ from: "11:00", things: ["shift"] },
      });
    const wrong = (things: ToldThing[]) =>
      amiss(dayOf(""), text, { people: [], things, news: [gone], questions: [] }, false).map(
        ({ says }) => says,
      );
    expect(wrong([shift]).join(" ")).toMatch(/at home for this at 11/);
    expect(wrong([shift, tow]).join(" ")).not.toMatch(/at home for this/);
  });

  it("of two who wrote it down, the one who left less of it out counts", () => {
    const text = "Volunteer shift 10:30 to 12:30, the garage tows the car at 11 and I hand over the key",
      shift = thing("Volunteer shift 10:30 to 12:30", "Volunteer shift", { start: "10:30", end: "12:30" }),
      tow = thing("the garage tows the car at 11", "Tow truck", { place: "home", start: "11:00" });
    const written = (things: ToldThing[], more: ToldNews[] = []) => {
      const told: Told = { people: [], things, news: more, questions: [] };
      return { told, wrong: amiss(dayOf(""), text, told, false) };
    };
    const full = written([shift, tow]),
      // To write that it changes nothing is no way of hearing it.
      less = written([shift], [news("nothing", "the garage tows the car at 11 and I hand over the key")]);
    expect(fullerOf(text, less, full)).toBe(full);
    expect(fullerOf(text, full, less)).toBe(full);
  });

  const words = "Pharmacy shift 8 to 1, chem exam 11 to 12:30 and I can't miss it, the boss hates changes",
    things = [
      thing("Pharmacy shift 8 to 1", "Pharmacy shift", { place: "work", start: "8:00", end: "13:00" }),
      thing("chem exam 11 to 12:30", "Chem exam", { place: "school", start: "11:00", end: "12:30" }),
    ];
  it("an exam in the middle of a shift is one clash, and no time in which the exam can't be", () => {
    const cannot = news("cannot", "chem exam 11 to 12:30", { who: "you", from: "11:00", until: "12:30" });
    const { shock } = hear(dayOf(""), words, { things, news: [cannot] }, false);
    expect(shock?.blocks ?? []).toEqual([]);
  });

  it("asks who else could sit with her, and does not say that the day is lost", () => {
    const text = "Look after Nan from 11 to 1:30, heart clinic at 11:40 and it can't be moved";
    const day = after(
      dayOf(""),
      hear(
        dayOf(""),
        text,
        {
          people: [{ name: "Nan", role: "adult", side: "home", helps: false }],
          things: [
            thing("Look after Nan from 11 to 1:30", "Look after Nan", {
              ...{ place: "home", start: "11:00", end: "13:30", with: ["Nan"], firm: true },
            }),
            thing("heart clinic at 11:40 and it can't be moved", "Heart clinic", {
              ...{ place: "clinic", start: "11:40", firm: true },
            }),
          ],
        },
        false,
      ),
    );
    expect(choiceIn(day)?.says).toMatch(/Who else could look after Nan from 11 am to 1:30 pm\?/);
  });

  it("slept through the gym when it is written at half past eight, and not only the last five minutes", () => {
    const { day: planned, shock } = read("gym 7, work 9-5, date 8. overslept till 8:30", {
      minute: at(8, 30),
    });
    const day = applyShock(planned, shock!);
    expect(day.blocks).toMatchObject([{ who: "you", from: at(7) }]);
  });

  it("keeps the fever when the one who looked it over had nothing to say", () => {
    const day = dayOf("9 standup, 11 dentist, lunch with Sam at 1, pick up Leo from school at 3"),
      text = "school just called, Leo has a fever";
    const heard = hear(day, text, { news: [news("minding", text, { with: ["Leo"], until: "15:00" })] });
    expect(heard.shock).not.toBeNull();
    const read = { ...heard, busy: [] };
    expect(changedBy(day, read, NOTHING_TOLD, text)?.shock ?? read.shock).toEqual(heard.shock);
    expect(changedBy(day, read, NOTHING_TOLD, text)?.unsure ?? []).toEqual([]);
  });

  it("does not say that it did not understand the very words it acts on", () => {
    const day = dayOf("look after Glenys 11 to 1:30, heart clinic 11:40"),
      text = "Our neighbour Beryl can sit with her from 11 until 1",
      n = day.things.findIndex(({ title }) => /Glenys/.test(title)) + 1;
    const read = { ...hear(day, text, {}), busy: [] };
    expect(read.unsure.join(" ")).toMatch(/Beryl/);
    const changed = changedBy(
      day,
      read,
      {
        ...NOTHING_TOLD,
        right: [1, 2],
        helps: [{ who: "Beryl", n, how: "does" }],
        hours: [{ who: "Beryl", from: "11:00", until: "13:00" }],
      },
      text,
    );
    expect(changed?.people.map(({ name }) => name)).toContain("Beryl");
    expect(changed?.unsure).toEqual([]);
  });
});
