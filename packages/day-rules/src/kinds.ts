import { literal } from "./literal.ts";
import type { Firm, PlaceKind } from "./types.ts";

/** What everybody knows about a thing from its name alone: where it is, how long it takes, when people do it. */
export type Kind = {
  words: string[];
  place: PlaceKind;
  minutes: number;
  /** The hours in which it can start. The reader guesses morning or evening with it, the planner moves things inside it. */
  hours: [number, number];
  weight: 1 | 2 | 3;
  firm: Firm[];
  light: boolean;
  /** Comes round again by itself, so you skip it. Nobody finds a new day for a stand-up. */
  routine: boolean;
  /** Part of a job. Your mum does not do your stand-up. */
  job: boolean;
};

type Extra = Partial<Pick<Kind, "weight" | "firm" | "light" | "routine" | "job">>;
const kind = (words: string, place: PlaceKind, minutes: number, from: number, to: number, extra: Extra = {}): Kind =>
  ({ words: words.split(", "), place, minutes, hours: [from * 60, to * 60], weight: 1, firm: [], light: false, routine: false, job: place === "work", ...extra });

const CARE: Firm[] = ["time", "place", "today"];
const OWN: Firm[] = ["who", "place"];
const TICKET: Firm[] = ["time", "who", "place"];

// The first kind with a word in the title wins, so the more telling words come first.
export const KINDS: readonly Kind[] = [
  kind("school run, nursery run, drop off, school drop off, school pickup, school pick up", "school", 15, 7, 18, { weight: 2, firm: CARE }),
  kind("look after, babysit, watch the kids, mind the kids", "home", 180, 7, 20, { weight: 2, firm: CARE, light: true }),
  kind("health visitor, nurse visit, home visit", "home", 45, 8, 18, { firm: ["place"] }),
  kind("plumber, electrician, delivery, gas man, engineer visit, handyman, wait for", "home", 120, 8, 18, { firm: ["place"], light: true }),
  kind("flight, plane, fly", "airport", 180, 5, 22, { weight: 3, firm: TICKET }),
  kind("train, coach to, ferry", "station", 120, 5, 22, { weight: 2, firm: TICKET }),
  kind("exam, finals, driving test", "school", 120, 8, 17, { weight: 3, firm: TICKET }),
  kind("wedding, funeral, ceremony, christening", "worship", 120, 10, 18, { weight: 3, firm: TICKET }),
  kind("stand-up, standup, stand up, daily, scrum", "online", 15, 8, 12, { routine: true, job: true }),
  kind("job interview, interview", "work", 60, 8, 18, { weight: 3, firm: ["who"] }),
  kind("pitch, presentation, board meeting, launch, keynote, talk", "work", 60, 8, 18, { weight: 3 }),
  kind("parents evening, parents' evening, parent teacher, school play, sports day, recital", "school", 60, 8, 20, { weight: 2, firm: ["time", "place"] }),
  kind("dentist, orthodontist, hygienist", "clinic", 40, 8, 18, { firm: OWN }),
  kind("surgery, operation, mri, scan, chemo, dialysis", "clinic", 120, 7, 18, { weight: 3, firm: OWN }),
  kind("doctor, gp, physio, therapy, therapist, optician, blood test, check-up, checkup, midwife, vaccination, jab, clinic, hospital, dermatologist", "clinic", 40, 8, 18, { weight: 2, firm: OWN }),
  kind("vet", "clinic", 40, 8, 18, { weight: 2, firm: ["place"] }),
  kind("haircut, hairdresser, barber, nails, salon, massage, facial", "salon", 45, 9, 19, { firm: OWN }),
  kind("mechanic, garage, car service, mot, tyres", "garage", 30, 8, 18, { firm: ["place"] }),
  kind("breakfast", "food", 45, 6, 11, { firm: ["who"] }),
  kind("brunch", "food", 90, 10, 13, { firm: ["who"] }),
  kind("lunch", "food", 60, 11.5, 14.5, { firm: ["who"] }),
  kind("dinner, supper, anniversary", "food", 120, 17.5, 20, { weight: 2, firm: ["who"] }),
  kind("pizza, sushi, curry, burgers, meal, restaurant", "food", 90, 11.5, 20.5, { firm: ["who"] }),
  kind("date, date night", "food", 120, 17, 21, { firm: ["who"] }),
  kind("swimming, swim, aqua", "pool", 60, 6, 20, { firm: ["place"] }),
  kind("movie, film, cinema, concert, gig, theatre, theater, show, opera, match", "stage", 150, 13, 21, { firm: ["time", "place"] }),
  kind("rehearsal, band practice, choir", "stage", 90, 10, 21, { firm: ["who", "place"] }),
  kind("football, soccer, tennis, cricket, basketball, climbing, ballet, dance, karate, judo, gymnastics, padel, badminton", "gym", 60, 7, 21, { firm: ["place"] }),
  kind("gym, yoga, pilates, spin, workout, crossfit, training, practice", "gym", 60, 6, 21, { firm: ["who"], routine: true }),
  kind("party, birthday, reception", "party", 120, 11, 21, { weight: 2, firm: ["who"] }),
  kind("church, mass, mosque, prayers, temple, synagogue", "worship", 60, 7, 20, { firm: ["time", "who", "place"] }),
  kind("shift", "work", 480, 6, 22, { weight: 2, firm: ["time", "place"], routine: true }),
  kind("lecture, seminar, class, lab, tutorial, lesson, tutoring", "school", 60, 8, 20, { firm: ["time"], routine: true }),
  kind("teaching, teach", "school", 360, 7, 20, { weight: 2, firm: ["time", "place"] }),
  kind("study, studying, revision, revise, study group, essay", "school", 90, 8, 22),
  kind("coffee, tea, cafe", "cafe", 45, 8, 18, { firm: ["who"] }),
  kind("drinks, pub, bar, beers", "party", 120, 16, 22, { firm: ["who"] }),
  kind("groceries, grocery, shopping, supermarket, shop, pharmacy, chemist, post office, bank, parcel, package, errands, prescription, buy, dry cleaning", "shop", 30, 8, 21),
  kind("picnic, playground, park, playdate, walk, run, jog, bike ride", "park", 60, 6, 20, { routine: true }),
  kind("hotel, check in, check-in", "hotel", 20, 11, 23, { firm: ["place"] }),
  kind("call, zoom, phone, facetime, webinar, video call, ring", "online", 30, 8, 21),
  kind("meeting, meet, review, 1:1, 1 to 1, 1 on 1, 1-1, one on one, one to one, demo, workshop, client, sync, retro, planning, all hands, kick off, kick-off, kickoff, catch up, catch-up, office, brainstorm, offsite, report, deadline, marking, grading, training day", "work", 45, 8, 18),
  kind("wake up, get up, get ready, shower", "home", 20, 5, 11, { routine: true }),
  kind("bus", "station", 30, 5, 23, { firm: ["place"] }),
  kind("emails, email, admin, paperwork, invoices, inbox", "work", 30, 7, 21, { routine: true }),
  kind("viewing, house viewing, flat viewing", "other", 30, 9, 19, { weight: 2, firm: ["place"] }),
  kind("homework, laundry, clean, cleaning, cook, cooking, bake, nap, bath, bedtime, bed, pack, packing, tidy, garden", "home", 45, 7, 21),
];

const MATCHERS = KINDS.map((k) => ({ kind: k, match: new RegExp(`(^|[^a-z0-9])(${k.words.map(literal).join("|")})s?(?![a-z0-9])`, "i") }));

const known = new Map<string, Kind | null>();
export function kindOf(title: string): Kind | null {
  let found = known.get(title);
  if (found === undefined) known.set(title, (found = MATCHERS.find((m) => m.match.test(title))?.kind ?? null));
  return found;
}

export const KIND_WORDS: ReadonlySet<string> = new Set(KINDS.flatMap((k) => k.words.flatMap((w) => w.split(" "))));
