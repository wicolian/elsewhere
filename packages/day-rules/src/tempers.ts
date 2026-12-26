import type { Measure } from "./measure.ts";

export type TemperKey = "ask" | "keep" | "big" | "quiet" | "home" | "room" | "evening" | "people";
export type Temper = {
  key: TemperKey;
  name: string;
  /** One sentence for the person. */
  says: string;
  /** What the model gets told. */
  brief: string;
  /** Does a plan do what the name says? */
  keeps(m: Measure): boolean;
  /** How far it goes with what the name says, in minutes. Only for the sake of this may a plan touch what was fine. */
  does(m: Measure): number;
  /** The name is true or it is not: whoever has to go out anyway gains nothing from a haircut that was given up. */
  allOrNothing?: true;
  /** Lower is better. */
  weigh(m: Measure): number;
};

export const BROKEN = 1000;
const HOUR = 60;
/** A plan that does not do what its name says is the wrong plan, unless there is no other. */
const NAME_ONLY = 40;
/** But nobody stays away from work only to have half an hour everywhere. */
const NO_ROOM = 12;
/** Half an hour of room, and done by six. */
export const ROOM = 30,
  EVENING_STARTS = 18 * 60;
/** One trouble is no reason to call off the whole day, whatever the name of the plan. With more than two, the name has to be worth it. */
const FEW_SPOILED = 2,
  SPOILED = 25;
/** Whoever stays in would rather have somebody else go than call it off. */
const CALLED_OFF = 4;
/** Nobody hands over a shift at the hospital only to have the evening off. */
const NOT_THE_BIG_ONE = 45;
/** Two changes of who looks after Leo are fine. With every one after that, nobody knows any more whose turn it is. */
const RELAY = 4;
/** What nobody likes, whatever they are after. Every temper bends some of these. */
const DISLIKES = {
  problems: BROKEN,
  work: 1,
  home: 1,
  ask: 0.8,
  tell: 0.4,
  moved: 0.6,
  shifted: 1 / 240,
  handed: 0.6,
  juggled: 1.5,
  big: 6,
  gaveUpBig: 15,
  helped: 1 / 90,
  handovers: 0.7,
  extra: 3,
  heaviest: 1.2,
  favours: 7,
  fidgets: 4,
};

const weigher =
  (bend: Partial<typeof DISLIKES>, more: (m: Measure) => number = () => 0) =>
  (m: Measure): number => {
    const d = { ...DISLIKES, ...bend };
    return (
      m.problems * d.problems +
      m.lost.work * d.work +
      m.lost.home * d.home +
      m.asks.length * d.ask +
      (m.tells.length + m.outside) * d.tell +
      m.moved * d.moved +
      m.shifted * d.shifted +
      m.handed * d.handed +
      m.juggled * d.juggled +
      (m.keptBig ? 0 : d.big) +
      m.gaveUpBig * d.gaveUpBig +
      m.helped * d.helped +
      m.handovers * d.handovers +
      Math.max(0, m.handovers - 2) * RELAY +
      Math.max(0, m.spoiled - FEW_SPOILED) * SPOILED +
      m.extra * d.extra +
      m.favours * d.favours +
      m.fidgets * d.fidgets +
      (Math.max(0, m.heaviest - 180) / 60) * d.heaviest +
      Math.max(0, 10 - m.slack) / 5 +
      more(m)
    );
  };

const TEMPERAMENTS: readonly Temper[] = [
  {
    key: "ask",
    name: "Ask for help",
    says: "The people around you take things over, so you carry less.",
    brief:
      "Hand things to people who can really do them. Prefer handing over to dropping. Spread it, so nobody gets everything.",
    keeps: (m) => m.takenOver > 0 || !m.changed,
    does: (m) => m.helped,
    weigh: weigher({ ask: 0.1, handed: -2, helped: -1 / 60, handovers: 0.2, heaviest: 3 }),
  },
  {
    key: "keep",
    name: "Keep every promise",
    says: "Everything that can still happen today does, even if it moves.",
    brief:
      "Drop nothing and leave nothing for another day unless there is no other way. Move, shorten, go online or hand over instead.",
    keeps: (m) => m.later + m.dropped + m.gaveUpBig === 0,
    does: () => 0,
    weigh: weigher({ work: 4, home: 4, ask: 0.3, tell: 0.2, moved: 0.3, handed: 0.5, juggled: 3 }),
  },
  {
    key: "big",
    name: "Protect the big one",
    says: "What today is about gets all of you. The rest makes room.",
    brief:
      "The things with importance 3 stay at their time, done by the same person, with nothing else going on around them. Give up smaller things to make room.",
    keeps: (m) => m.gaveUpBig === 0,
    does: (m) => (m.keptBig ? HOUR : 0) - HOUR * m.gaveUpBig,
    weigh: weigher({ big: 60, juggled: 8, work: 0.5, home: 0.8 }, (m) => -Math.min(m.slack, 45) / 8),
  },
  {
    key: "quiet",
    name: "Tell the fewest people",
    says: "As few messages as possible. You sort most of it out yourself.",
    brief:
      "Every person you have to write to counts against you. Solve it with changes that touch nobody else, or the same person twice.",
    keeps: () => true,
    does: () => 0,
    weigh: weigher({ ask: 30, tell: 28, juggled: 0.5, work: 0.7, home: 0.7, big: 15 }),
  },
  {
    key: "home",
    name: "Do it from home",
    says: "You stay in. Calls go online and people come to you.",
    brief:
      "Leave the house as little as you can. Take meetings online, have meals at home, hand over what needs somebody outside.",
    keeps: (m) => m.trips === 0,
    does: (m) => -HOUR * m.trips,
    allOrNothing: true,
    weigh: weigher(
      { juggled: 0.2, big: 4.5, gaveUpBig: NOT_THE_BIG_ONE },
      (m) => m.trips * 5 + m.spoiled * CALLED_OFF,
    ),
  },
  {
    key: "room",
    name: "Leave room to breathe",
    says: "Fewer things and longer gaps, so nothing else can break.",
    brief:
      "Give up small things until there is a real gap between everything that is left. At least half an hour everywhere.",
    keeps: (m) => m.slack >= ROOM,
    // Half an hour is enough, and it is not worth what today is about.
    does: (m) => Math.min(m.slack, ROOM) - HOUR * m.gaveUpBig,
    weigh: weigher(
      { work: 0.8, home: 0.5, juggled: 4, extra: 1, big: 12 },
      (m) => -Math.min(m.slack, 60) / 6 - m.free / 50,
    ),
  },
  {
    key: "evening",
    name: "Free evening",
    says: "Done by late afternoon. Tonight is for the sofa.",
    brief: "Nothing after about 5 pm. Bring things forward, leave the evening things for another day.",
    keeps: (m) => m.endsAt <= EVENING_STARTS,
    does: (m) => -Math.max(m.endsAt, 17 * HOUR),
    allOrNothing: true,
    weigh: weigher(
      { home: 0.6, extra: 1, fidgets: 1, gaveUpBig: NOT_THE_BIG_ONE },
      (m) => Math.max(0, m.endsAt - 17 * 60) / 12,
    ),
  },
  {
    key: "people",
    name: "People first",
    says: "Work gives way. The people in your life don't.",
    brief: "Keep every thing with family and friends. Hand over, shorten or postpone work, even the big one.",
    keeps: (m) => m.letDown === 0,
    does: (m) => -HOUR * m.letDown,
    weigh: weigher(
      { home: 3, work: 0.8, big: 0, gaveUpBig: 4, handed: 0, helped: 0, heaviest: 0.3, extra: 1 },
      (m) => Math.min(m.work, 90) / 12,
    ),
  },
];

export const TEMPERS: readonly Temper[] = TEMPERAMENTS.map((t) => ({
  ...t,
  weigh: (m) => t.weigh(m) + (t.keeps(m) ? 0 : t.key === "room" ? NO_ROOM : NAME_ONLY),
}));
