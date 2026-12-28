/** Minutes after midnight of the day, in the person's own time. 8:40 is 520. It may pass 1440. */
export type Minute = number;

export const PLACE_KINDS = [
  "home",
  "work",
  "school",
  "clinic",
  "food",
  "cafe",
  "shop",
  "gym",
  "pool",
  "park",
  "party",
  "airport",
  "station",
  "online",
  "salon",
  "garage",
  "stage",
  "hotel",
  "worship",
  "other",
] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export type Person = {
  key: string;
  name: string;
  /** desk: a business or a customer. You can ask them for another day, but they don't do your things for you. */
  role: "you" | "adult" | "child" | "desk";
  /** Who to ask for what. Your dad does not give your pitch, and a colleague does not fetch your child. */
  side: "home" | "work";
  /** 0 to 7. */
  ink: number;
  /** Said no to something today. Then a plan gives them nothing more to do: a second favour right after a no is a lot to ask. */
  saidNo?: true;
  /** Nobody is to ask them for anything. What they are part of stays as it is, or is off, and then they only hear that. */
  unasked?: true;
  /** Only somebody they meet today, as far as anybody knows. Nobody hands their child to such a person. */
  met?: boolean;
  /** Ill, frail, the boss, or not on speaking terms: they are part of the day, and nobody asks them to do anything in it. */
  helps?: false;
  /** What they said about this person, in a few words: "can hold a dog, isn't a groomer". */
  note?: string;
};

/**
 * What nobody can change about a thing.
 * time: when it is (a flight, the school bell). who: who goes (your own dentist). place: where it is (a swim).
 * today: that it happens today (a child is waiting). Dropping it, or leaving it for another day, is a problem.
 */
export const FIRM = ["time", "who", "place", "today"] as const;
export type Firm = (typeof FIRM)[number];

export type Thing = {
  key: string;
  title: string;
  place: PlaceKind;
  /** Tells two places of one kind apart ("Leo's school"). Same place and where: no travel between them. */
  where: string;
  start: Minute;
  end: Minute;
  /** The person who has to be there. null: nobody yet, which is a problem. */
  doer: string | null;
  /** Whose it was before somebody took it over. Not there as long as it is with whoever always had it. */
  whose?: string | null;
  /** Everyone else in it. */
  with: string[];
  /** 3: what today is about. */
  weight: 1 | 2 | 3;
  firm: Firm[];
  /** You only have to be there (a child asleep, waiting for the plumber). Something else fits, in the same place or online. */
  light: boolean;
  /** off: dropped. later: another day. */
  state: "on" | "off" | "later";
  /** Why it cannot happen as it stands ("The flight is cancelled"). A problem until its time or place changes. */
  stuck: string | null;
  /**
   * How they get there, once their own way is gone: "lost", "bus", "taxi", or the key of whoever drives them. The bus is slow,
   * and it is what they take when there is time enough. It stays "lost" when
   * the thing needs no way there any more, because somebody else does it or it is online. Only a thing that is stuck waits for one.
   */
  ride?: string;
  /** Minutes before the start at which you have to be there: nobody walks onto a plane. */
  early?: number;
  /** They said themselves that it can't change, so nobody asks again. */
  sure?: true;
  /** Somebody else is in it, and they said until when it goes. Whoever that is has to say yes before it ends sooner. */
  whole?: true;
  /**
   * The latest it can be over, in their words "by 4". `to`: who waits for it and can give more time, null when nobody is known.
   * `begins`: they have to be there by then ("at the airport by 4"), so it is the latest it can begin. `shuts`: that is when
   * the shop closes, and it opens again tomorrow.
   */
  due?: { by: Minute; to: string | null; begins?: true; shuts?: true };
  /** We chose when it begins, because nobody said. So nobody is told that it was agreed for then. */
  ours?: true;
  /** Who could do it instead and who could not, from somebody who read the whole day. About everybody else the rules decide. */
  can?: string[];
  cannot?: string[];
  /** Another town, and how long it takes from there to the other one of this day. */
  far?: { town: string; minutes: Minute };
  /** Who offered to drive them there. Then nobody else is asked for a lift. */
  lifts?: string[];
  /** What has to be over before it can begin: the flat is empty before the keys go back. */
  after?: string[];
  /** Somebody else has the room or the yard at that hour: whoever goes there, it does not work. */
  taken?: true;
  /** It can be at any time while the office is open. */
  within?: { from: Minute; until: Minute };
  /** What this plan does about it, in the words of whoever thought of it. */
  told?: string;
  /** What this plan says to people about it, in the words of whoever thought of it. */
  tells?: Tell[];
  /** On the first thing a plan changes: the whole plan, in the words of whoever thought of it. */
  way?: Way;
  /** The hours in which nobody at all can do it: no power until one, a cake that is ready at eleven. */
  off?: { from: Minute; until: Minute; why: string };
};

/** where null: can do nothing. where set: has to be at that place, and can still do things there or online. */
export type Block = {
  key: string;
  who: string;
  from: Minute;
  until: Minute;
  where: string | null;
  /**
   * The only place where they can't be, so everywhere else goes on: "I can't get to the office before 12". Null: they can be at
   * home and nowhere else, and nobody says that they are at home. `where` is null as well then.
   */
  not?: string | null;
  why: string;
  /** The thing this person said no to. No plan asks them for it again today, at any hour. */
  about?: string;
  /** Only that thing. With a bad back you carry nothing, and still chair the meeting. */
  only?: true;
};

/**
 * What they ask of every plan. The day itself stays as it is, so a wish that is taken back leaves no trace.
 * spare: nobody asks this person for anything, so what they are part of stays as it is, and nothing goes to them. Only the
 * rules say the rest: the things in `off` can't stay, so those are called off, and with `asIs` they go on with what they took
 * over before, because nobody else can. keep: what `what` says about a thing stays as it is. wait: a thing may give way.
 * home: home from then on. free: nothing in that time. drive: no driving, so every way they go needs a lift or a taxi.
 */
export type Wanted =
  | { kind: "spare"; who: string; off?: string[]; asIs?: true }
  | { kind: "keep"; thing: string; what: Firm[] }
  | { kind: "wait"; thing: string }
  | { kind: "home"; from: Minute }
  | { kind: "free"; from: Minute; until: Minute }
  | { kind: "drive" };
/** `says` is what the screen shows: "Not Dad", "Home by 5 pm". */
export type Wish = { key: string; says: string } & Wanted;

export type Day = {
  minute: Minute;
  /** Minutes between two places. */
  travel: number;
  /** The same for whoever gets a taxi or a lift, while `travel` is what it takes without their own car. Left out when they have it. */
  usual?: number;
  /** What went wrong, in the words it was told in. Letters start with it. */
  wrong: string | null;
  people: Person[];
  things: Thing[];
  blocks: Block[];
  /** Left out when there is none. */
  wishes?: Wish[];
  /** More than one thing went wrong, one after the other, and `wrong` is only the last. Left out when it is all there was. */
  several?: true;
  /** Everything they said went wrong, one by one. Left out when nobody typed it. */
  troubles?: Trouble[];
  /** Somebody who understands people read it, see `friend/`. Left out when only the rules did. */
  friend?: {
    problem: string;
    /** What else they said that a plan has to know: until when the office is open, how long the way takes. */
    facts?: string[];
    plans: Suggestion[];
    /** Where each of the eight begins, in the order of `TEMPERS`, so that they do not all say the same. */
    eight?: string[];
    /** What looks wrong to a clock and to nobody who knows them: no way out changes anything about it. */
    fine?: string[];
    /** The hour it was when they wrote, or the hour of the last thing that had happened. No plan can do anything before it. */
    hour?: Minute;
    /** Something was wrong, and what they told after that made it right again. */
    solved?: true;
  };
};
/** A message. `to`: null for somebody who is not in the day, like the garage. `asks`: they have to say yes to it. */
export type Tell = { to: string | null; name: string; asks: boolean; text: string };
/** `open`: what stays unsolved. `fine`: what a clock found and `open` says in words, see `nameOfTrouble`. */
export type Way = { says: string; open: string | null; fine?: string[] };
/** One change of a plan. `thing` is left out for something new, which has a `title` then. */
export type Step = {
  do: "move" | "give" | "place" | "online" | "ride" | "skip" | "later" | "shorter" | "new" | "keep";
  says: string;
  thing?: string;
  title?: string;
  start?: Minute;
  end?: Minute;
  who?: string;
  /** Everybody else who is in it then, one key after the other with a comma in between. */
  with?: string;
  place?: string;
  tells?: Tell[];
  way?: Way;
};
/** A way out, as a friend would tell it. `open`: what it leaves unsolved. */
export type Suggestion = Way & { steps: Step[] };
/** `says` in their own words. `acts`: false when it changes nothing in the day, so no plan can solve it. */
export type Trouble = { says: string; acts: boolean };

export type Shock = {
  says: string;
  blocks: Block[];
  add: Thing[];
  /** Things that have a new time now, whether you like it or not. */
  move: { thing: string; start: Minute; end: Minute }[];
  stuck: { thing: string; why: string }[];
  travel: number | null;
  /** The things you can't drive to any more. When they are not stuck as well, there is a slower way: `travel` says how slow. */
  rides?: string[];
  /** Things that just don't happen now, and nobody misses them: the sitter who cancelled does not come at seven. */
  gone?: string[];
};

export type Problem = {
  kind: "clash" | "travel" | "blocked" | "stuck" | "nobody" | "past";
  things: string[];
  who: string | null;
  at: Minute;
  says: string;
};

export type Sample = {
  key: string;
  /** Whose day it is, in a few words. */
  name: string;
  says: string;
  day: Day;
  shocks: (Shock & { key: string })[];
};

/** The place of everything that happens at your own home. */
export const HOME = "Home";
