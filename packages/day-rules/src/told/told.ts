// What a careful reader writes down of somebody's words. A model fills this in, and nothing in it is believed: `amiss.ts`
// holds it against the words, and `account.ts` makes a day of it.
import type { Minute, Person, PlaceKind, Shock, Wanted } from "../types.ts";

/** Everything that can happen to a day. A trouble that is none of these is not understood, and gets asked about. */
export const NEWS = ["cannot", "needed", "minding", "newTime", "off", "noRide", "slower", "nothing"] as const;
export type NewsKind = (typeof NEWS)[number];

/** Times are written "14:30". What comes after midnight goes on counting, or simply starts again at 0. */
export type ToldThing = {
  key: string;
  /** The words it comes from, letter by letter. */
  said: string;
  title: string;
  place: PlaceKind;
  where?: string | null;
  start?: string | null;
  end?: string | null;
  /** It only has to be over by then. */
  by?: string | null;
  /** How long it takes, when they say that and not when it begins. */
  minutes?: number | null;
  who?: string | null;
  with?: string[] | null;
  /** Nobody moves it, and it cannot be missed. */
  fixed?: boolean | null;
};
export type ToldNews = {
  what: NewsKind;
  said: string;
  /** What happened, in a short sentence about "you". */
  why: string;
  who?: string | null;
  with?: string[] | null;
  /** Keys. */
  things?: string[] | null;
  from?: string | null;
  until?: string | null;
  minutes?: number | null;
  place?: PlaceKind | null;
  where?: string | null;
};
export type ToldPerson = {
  name: string;
  role: Exclude<Person["role"], "you">;
  side: Person["side"];
  /** Can help between these. */
  from?: string | null;
  until?: string | null;
  /** Nobody can ask them to do a thing today. */
  helps?: boolean | null;
};
/** What they ask of every plan, whatever happened. */
export const WISHES = ["spare", "keep", "wait", "home", "free", "noDriving"] as const;
/** What about a thing has to stay. */
export const HOLDS = ["all", "today", "time", "who", "place"] as const;
export type ToldWish = {
  what: (typeof WISHES)[number];
  said: string;
  /** Who is to be left alone. */
  who?: string | null;
  /** The key of what stays, or can wait. */
  thing?: string | null;
  hold?: (typeof HOLDS)[number] | null;
  from?: string | null;
  until?: string | null;
};
export type ToldQuestion = {
  about: string;
  asks: string;
  answers: { says: string; news?: ToldNews[] | null; wishes?: ToldWish[] | null }[];
};
export type Told = {
  people: ToldPerson[];
  things: ToldThing[];
  news: ToldNews[];
  wishes?: ToldWish[] | null;
  questions: ToldQuestion[];
};

/** What an answer does to the day. Everything in it is ready, so no answer needs a model. */
export type Does = {
  shock: Shock | null;
  /** This thing can move after all. */
  loosen: string | null;
  /** They ask this of every plan. Not there when they don't. */
  wishes?: Wanted[];
};
/** One short question with two or three answers to tap. */
export type Question = {
  key: string;
  kind: "unclear" | "when" | "howLong" | "canItMove";
  /** Their own words that it is about, or the name of the thing. */
  about: string;
  /** The thing it is about, when it is on the day. */
  thing: string | null;
  says: string;
  answers: { says: string; does: Does }[];
};
/** More than this at once is a form. */
export const QUESTIONS = 2,
  ANSWERS = 3;

const CLOCK = /^(\d{1,2}):(\d{2})$/;
/** "14:30" in minutes. Null when it is no time at all. */
export function minuteIn(time: string | null | undefined): Minute | null {
  const found = CLOCK.exec(time?.trim() ?? "");
  if (!found) return null;
  const [hour, minute] = [Number(found[1]), Number(found[2])];
  return hour <= 36 && minute < 60 ? hour * 60 + minute : null;
}
/** Minutes the way a reader writes them. */
export const written = (at: Minute) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`;
