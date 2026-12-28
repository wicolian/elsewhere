import type { FunctionReturnType } from "convex/server";
import type { Change, Choice, Day, ToTell, Unkept } from "day-rules";
import type { api } from "../../convex/_generated/api";
import type { Shown } from "../../convex/shows";
import type { Id } from "../../convex/_generated/dataModel";
import type { Channel } from "../../convex/phone/photon";
import type { Brought, Due } from "./calendar";

export type Toy = "blue" | "pink";
export type Letter = {
  /** null while it is only part of a plan */
  id: Id<"letters"> | null;
  /** key of the person it goes to */
  to: string;
  /** it needs a yes, and is not only news */
  asks: boolean;
  /** keys of the things it is about */
  about: string[];
  /** what is different for them, to be drawn on their own day */
  shows: Shown[];
  text: string;
  state: "held" | "sent" | "yes" | "no";
  /** a no to one part of it, so the rest is a yes */
  partly: boolean;
  /** what that part is called */
  refused: string[];
  /** you have sent it on yourself */
  passed: boolean;
  /** how far your own mail got with it. null: it is yours to pass on */
  mail: "sending" | "sent" | "unsure" | "failed" | null;
  /** what they wrote back */
  note: string | null;
  /** on a sample day: until when you may answer for them, before the app does. null: they answer themselves */
  waits: number | null;
  /** the page where they answer */
  link: string | null;
  /** a toy that asks them by video, on the page behind the link */
  film: { toy: Toy; state: "making" | "ready" | "failed"; url: string | null } | null;
  /** how to get it to them, for somebody you keep in your account */
  reach: { phone: string | null; email: string | null } | null;
};

/** `answers` are sentences or times. The number of the one they tap goes back to the server. */
export type Question = { key: string; says: string; thing: string | null; about: string; answers: string[] };

export type DayState = {
  id: string;
  day: Day;
  /** the moment it began. null for a sample, which is on no date at all */
  midnight: number | null;
  /** you may change it. A guest with a link can only look */
  mine: boolean;
  /** a sample day: its people are played by the app */
  sample: { key: string; name: string; says: string; shocks: { key: string; says: string }[] } | null;
  letters: Letter[];
  /** words are being turned into a day right now */
  reading: boolean;
  /** what could not be made out of the last words, in sentences */
  unsure: string[];
  /** what has to be asked before the day can be right, with the answers to tap. Two at most */
  questions: Question[];
  /** why no plan can save this day, and the keys of the things to choose between. null when it is worth looking for one */
  choice: Choice | null;
  /** somebody else may look at it, with a link */
  shared: boolean;
  /** the name your messages are signed with. null until you give one */
  from: string | null;
  /** people who are not in the day, and still have to hear about the plan you kept */
  yours: Yours[];
};

export type Yours = ToTell & { done: boolean };

/** What you can do with a day of your own. */
export type Owning = {
  /** say it again, starting from the words it was made of. null when this tab does not have them any more */
  rephrase: (() => void) | null;
  /** reads the same words once more. null when this tab does not have them any more */
  readAgain: (() => void) | null;
  /** a link for somebody who may look at it, or nobody any more */
  share(on: boolean): Promise<string | null>;
  forget(): Promise<void>;
  /** the name people see on your messages */
  sign(name: string): Promise<string | null>;
  /** you have sent this message on, so now it is their turn */
  passOn(letter: Letter): void;
  /** let a toy ask them by video. Says whether one is being made. null when there are no films here */
  film: ((letter: Letter, toy: Toy) => Promise<boolean>) | null;
  /** null when this day has nothing to do with a calendar */
  calendar: OwnCalendar | null;
  /** null when messages can't go out by mail here */
  mail: OwnMail | null;
  /** null when a day can't be texted here */
  phone: OwnPhone | null;
};

export type OwnCalendar = {
  due: Due;
  /** how this day came out of the calendar. Only right after it did */
  brought: Brought | null;
  /** Both say what could not be done, in sentences. */
  write(): Promise<string[]>;
  putBack(): Promise<string[]>;
  /** your own things that are not in it, as "Dentist at 10 am", and how many we have put there */
  fresh: string[];
  added: number;
  /** puts those in as new events. Says what could not be done, too */
  add(): Promise<string[]>;
  /** read it again: what is new comes along */
  again(): Promise<void>;
};

export type OwnMail = {
  connected: boolean;
  /** the messages of the plan you keep leave by themselves */
  on: boolean;
  set(on: boolean): void;
};

export type OwnPhone = {
  apps: Channel[];
  /** the phone of this day, or the number it still has to send those words to */
  link:
    | { state: "linked"; app: Channel }
    | { state: "waiting"; app: Channel; line: string; words: string }
    | null;
  /** Says why not, when it can't be done. */
  pair(app: Channel, number: string): Promise<string | null>;
  unlink(): void;
};

export type Plan = {
  key: string;
  name: string;
  says: string;
  /** the copy it is made in. null in the browser version, which keeps its copies itself */
  world: string | null;
  /** still being worked on, and what is happening in it */
  doing: string | null;
  /** no day that works could be found this way */
  failed: boolean;
  /** our pick already, while the others still make theirs different */
  isFirst?: boolean;
  /** 1 is the best, null while working */
  rank: number | null;
  /** two plans with the same shape are the same day, give or take an hour. null while working, and when it failed */
  shape: string | null;
  /** who made it: a model, a model that the rules had to help, or the rules alone */
  by: "ai" | "helped" | "rules";
  /** the model that made it, when that is not the one that thinks for all the others */
  mind: string | null;
  /** a run of a model from an earlier day, played again. Which model that was, and when */
  earlier: { model: string; on: string } | null;
  /** what does not work in it, or not yet. A plan that is ready with something in here could not save the whole day */
  problems: string[];
  /** what you asked of all eight and this one does not do. `never`: no plan can */
  unkept: Unkept[];
  /** what you said went wrong and this plan does nothing about, in your own words */
  unsolved: string[];
  /** why the plan is not what its name says, when no plan can be that today. null when it is */
  untrue: string | null;
  changes: Change[];
  letters: Letter[];
};

/** The plan and the real day changed the same thing. What each side says. */
export type Clash = { key: string; says: string; reality: string; world: string };
export type Settled = Record<string, "reality" | "world">;

/** Everything the screens need. One version talks to Convex, one runs in the browser with rules only. */
export type DayApp = {
  /** undefined while loading */
  state: DayState | undefined;
  /** null for a sample day, and for a guest */
  owning: Owning | null;
  plans: Plan[] | null;
  /** the day inside one plan's copy. Ask for it within `InCopy` */
  usePlanDay(plan: string): Day | undefined;
  useClashes(plan: string | null): Clash[];
  shock(key: string): void;
  /** `answers`: the question on the screen that they answer with it. Then nothing else changes. */
  tell(text: string, answers?: string): Promise<boolean>;
  /** more of what was on the day all along. It is no news, and goes around the rest where it can */
  add(text: string): Promise<boolean>;
  /** tap an answer, by its number, to a question of the day */
  answer(question: string, answer: number): void;
  /** something you asked of all eight, by the key it has in `day.wishes`, does not count any more */
  takeBack(wish: string): void;
  /** miss a thing that nobody can move, because the day cannot hold it */
  giveUp(thing: string): void | Promise<unknown>;
  /** You go all the same, and get there late. */
  goLate(thing: string): void | Promise<unknown>;
  /** Somebody they only meet today may do this, about a child. */
  letHelp(thing: string, who: string): void | Promise<unknown>;
  /** They know somebody who can help. */
  bringFriend(): void | Promise<unknown>;
  /** False when the eight can't begin. Why is said already. */
  solve(): void | Promise<boolean>;
  /** You have opened a plan, so it stays the one you read. False when it has just become another one. */
  open(plan: string): Promise<boolean>;
  /** make a plan the real day. Says whether it happened */
  keep(plan: string, settled?: Settled): Promise<boolean>;
  /** pull one lever, in reality or in a plan's copy. Says why not when it cannot be done */
  pull(plan: string | null, name: string, args: Record<string, unknown>): Promise<string | null>;
  write(plan: string, to: string, text: string): Promise<string | null>;
  /** you have told them, or not yet after all */
  told(one: Yours, done: boolean): void;
  /** on a sample day, say yes or no in the place of whoever was asked */
  /** `cant`: the things a no is about, when the rest is a yes */
  answerFor(letter: Letter, answer: "yes" | "no", note?: string, cant?: string[]): Promise<void>;
  /** you are still choosing for them, so the app does not answer over your head */
  holdOn(letter: Letter): void;
  restart(): void;
  /** there is a microphone to offer */
  hears: boolean;
  /** null when nobody is here to talk to */
  talk: Talk | null;
};

/** `changed`: the plan is different now, and that can be taken back. `follows`: what comes of that. `offers`: what does work. */
export type Answer = Pick<
  FunctionReturnType<typeof api.talk.answer.say>,
  "own" | "facts" | "aloud" | "changed" | "follows" | "offers"
>;
/** Talking to whoever made a plan. */
export type Talk = {
  /** Rejects with a sentence for a person. */
  say(plan: string, text: string): Promise<Answer>;
  /** Do what it offered. Rejects with a sentence too. */
  take(plan: string, offer: Answer["offers"][number]): Promise<Answer>;
  /** Says why not, when it is too late for that. */
  undo(plan: string): Promise<string | null>;
  /** `pitch`: what it says for its plan. `own`: its last answer. `to`: its line to `other`. null when nobody here has a voice */
  aloud:
    ((plan: string, what: "pitch" | "own" | "to" | "stuck", other?: string) => Promise<ArrayBuffer>) | null;
};
