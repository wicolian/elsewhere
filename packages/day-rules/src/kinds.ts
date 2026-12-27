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
  /** What nobody can change about it. This holds too when a day forgets to say it: your teeth, your exam, your lunch with a friend. */
  firm: Firm[];
  light: boolean;
  /** Comes round again by itself, so you skip it. Nobody finds a new day for a stand-up. */
  routine: boolean;
  /** Part of a job. Your mum does not do your stand-up. */
  job: boolean;
};

type Extra = Partial<Pick<Kind, "weight" | "firm" | "light" | "routine" | "job">>;
const kind = (
  words: string,
  place: PlaceKind,
  minutes: number,
  from: number,
  to: number,
  extra: Extra = {},
): Kind => ({
  words: words.split(", "),
  place,
  minutes,
  hours: [from * 60, to * 60],
  weight: 1,
  firm: [],
  light: false,
  routine: false,
  job: place === "work",
  ...extra,
});

const CARE: Firm[] = ["time", "place", "today"];
const TICKET: Extra = { firm: ["time", "who", "place"] };
const YOURS: Extra = { firm: ["who"] };
const YOUR_BODY: Extra = { firm: ["who", "place"] };

// The first kind with a word in the title wins, so the more telling words come first.
export const KINDS: readonly Kind[] = [
  kind("school run, nursery run, school drop off, school pickup, school pick up", "school", 15, 7, 18, {
    weight: 2,
    firm: CARE,
  }),
  kind("look after, babysit, watch the kids, mind the kids", "home", 180, 7, 20, {
    weight: 2,
    firm: CARE,
    light: true,
  }),
  kind("health visitor, nurse visit, home visit", "home", 45, 8, 18, { firm: ["place"] }),
  kind(
    "plumber, electrician, roofer, roofers, decorator, decorators, builders, tiler, delivery, gas man, engineer visit, handyman, wait for",
    "home",
    120,
    8,
    16,
    {
      firm: ["place"],
      light: true,
    },
  ),
  // Before the clinics and the food: a shift at the hospital is a job, and so is closing the cafe.
  kind("shift", "work", 480, 6, 22, { weight: 2, firm: ["time", "place"], routine: true }),
  kind("open the, close the, open up, close up, opening up, closing up", "work", 60, 6, 22, {
    weight: 2,
    firm: CARE,
  }),
  // Nobody serves dinner at six in the morning.
  kind("lunch hours, lunch service, lunch rush", "work", 60, 11, 16, { weight: 2, firm: CARE }),
  kind("dinner service, dinner rush, evening service", "work", 180, 16, 23, { weight: 2, firm: CARE }),
  // The first thing a baker does, long before anybody is up.
  kind("dough", "work", 60, 3, 9, { firm: ["place", "today"] }),
  // The last one home. It waits for nobody, and there is no other.
  kind(
    "last bus, last train, last tube, last tram, last ferry, last metro, last boat",
    "station",
    30,
    15,
    25,
    { firm: ["time", "who", "place", "today"] },
  ),
  kind("flight, plane, fly", "airport", 180, 5, 22, { weight: 3, ...TICKET }),
  kind("train, coach to, ferry", "station", 120, 5, 22, { weight: 2, ...TICKET }),
  kind("driving test, drivers test, driver's test, road test", "school", 45, 8, 17, { weight: 3, ...TICKET }),
  kind("exam, finals", "school", 120, 8, 17, { weight: 3, ...TICKET }),
  // Whether these can move is asked: it is not for us to know.
  kind(
    "court date, court hearing, court case, in court, at court, jury duty, jury service, tribunal, visa appointment, citizenship test",
    "other",
    90,
    8,
    17,
    { weight: 3, ...YOUR_BODY },
  ),
  kind("graduation", "other", 120, 9, 18, { weight: 3, ...YOUR_BODY }),
  kind("wedding, funeral, ceremony, christening", "worship", 120, 10, 18, { weight: 3, ...TICKET }),
  kind("stand-up, standup, stand up, daily, scrum", "online", 15, 8, 12, { routine: true, job: true }),
  kind("inspection, audit, fire drill", "work", 60, 8, 17, { weight: 2, firm: CARE }),
  kind("photo shoot, photoshoot, photos", "work", 90, 9, 18, { weight: 2 }),
  kind("job interview, interview", "work", 60, 8, 18, { weight: 3, ...YOURS }),
  // Your supervisor wants to see you, and not whoever has time.
  kind(
    "supervisor meeting, meeting with my supervisor, viva, viva practice, thesis defence, thesis defense, performance review, one-to-one, 1:1",
    "work",
    45,
    8,
    18,
    { weight: 2, ...YOURS },
  ),
  kind("pitch, presentation, board meeting, launch, keynote, talk", "work", 60, 8, 18, { weight: 3 }),
  kind(
    "parents evening, parents' evening, parent teacher, school play, sports day, recital",
    "school",
    60,
    8,
    20,
    { weight: 2, firm: ["time", "place"] },
  ),
  kind("dentist, orthodontist, hygienist", "clinic", 40, 8, 17, YOUR_BODY),
  kind("surgery, operation, mri, scan, chemo, dialysis", "clinic", 120, 7, 18, { weight: 3, ...YOUR_BODY }),
  kind(
    "doctor, gp, cardiologist, neurologist, oncologist, gynaecologist, gynecologist, podiatrist, pediatrician, paediatrician, physio, therapy, therapist, optician, blood test, check-up, checkup, midwife, vaccination, jab, clinic, hospital, dermatologist",
    "clinic",
    40,
    8,
    17,
    { weight: 2, ...YOUR_BODY },
  ),
  // Cows do not wait.
  kind(
    "milking, milk the, feed the animals, feed the cows, feed the horses, feed the sheep, feed the chickens",
    "other",
    60,
    4,
    20,
    {
      weight: 2,
      firm: ["place", "today"],
    },
  ),
  kind("feed the dog, feed the cat, feed the cats, feed the dogs", "home", 15, 6, 21, {
    firm: ["place", "today"],
  }),
  kind("his pill, her pill, a pill, their pills, his pills, her pills", "home", 10, 6, 23, {
    weight: 2,
    firm: ["place", "today"],
  }),
  kind(
    "wrap the present, wrap the presents, wrap the gift, wrap the gifts, wrap presents, wrap a present, wrap up the present, wrap his present, wrap her present",
    "home",
    15,
    7,
    22,
  ),
  kind("kennel, cattery, dog sitter, cat sitter", "other", 30, 7, 19, { firm: ["place", "today"] }),
  kind("vet", "clinic", 40, 8, 17, { weight: 2, firm: ["place"] }),
  kind("haircut, hairdresser, barber, nails, salon, massage, facial", "salon", 45, 9, 19, YOUR_BODY),
  kind("mechanic, garage, car service, mot, tyres", "garage", 30, 8, 17, { firm: ["place"] }),
  kind("cook dinner, cooking dinner, make dinner, cook supper, make supper", "home", 45, 15, 20, {
    routine: true,
  }),
  kind("cook, cooking, bake, baking, meal prep", "home", 45, 7, 20, { routine: true }),
  kind("breakfast", "food", 45, 6, 11, YOURS),
  kind("brunch", "food", 90, 10, 13, YOURS),
  kind("lunch", "food", 60, 11.5, 14.5, YOURS),
  kind("dinner, supper, anniversary", "food", 120, 17.5, 20, { weight: 2, ...YOURS }),
  kind("pizza, sushi, curry, burgers, meal, restaurant", "food", 90, 11.5, 20.5, YOURS),
  kind("date, date night", "food", 120, 17, 20, YOURS),
  kind("swimming, swim, aqua", "pool", 60, 6, 20, YOUR_BODY),
  kind(
    "movie, film, cinema, concert, gig, theatre, theater, show, opera, match",
    "stage",
    150,
    13,
    21,
    TICKET,
  ),
  kind("rehearsal, band practice, choir", "stage", 90, 10, 21, { firm: ["who", "place"] }),
  kind(
    "football, soccer, tennis, cricket, basketball, handball, volleyball, netball, hockey, rugby, baseball, softball, squash, fencing, athletics, climbing, ballet, dance, karate, judo, gymnastics, padel, badminton",
    "gym",
    60,
    7,
    21,
    YOUR_BODY,
  ),
  kind("gym, yoga, pilates, spin, workout, crossfit, training, practice", "gym", 60, 6, 21, {
    ...YOUR_BODY,
    routine: true,
  }),
  kind("birthday call", "online", 30, 8, 21),
  kind("party, birthday, reception", "party", 120, 11, 21, { weight: 2, firm: ["who"] }),
  kind("church, mass, mosque, prayers, temple, synagogue", "worship", 60, 7, 20, {
    firm: ["time", "who", "place"],
  }),
  kind("lecture, seminar, class, lab, tutorial, lesson, tutoring", "school", 60, 8, 20, {
    firm: ["time", "who"],
    routine: true,
  }),
  kind("teaching, teach", "school", 360, 7, 20, { weight: 2, firm: ["time", "place"], job: true }),
  kind("revision, revise, revising", "home", 90, 8, 20.5, YOURS),
  kind("study, studying, study group, essay", "school", 90, 8, 20.5, YOURS),
  kind("coffee, tea, cafe", "cafe", 45, 8, 18, YOURS),
  kind("bbq, barbecue, cookout", "party", 120, 12, 20, { weight: 2, firm: ["who"] }),
  kind("drinks, pub, bar, beers", "party", 120, 16, 22, { firm: ["who"] }),
  kind("call the bank, call the doctor, call the insurance, call the landlord", "online", 15, 9, 16.5, YOURS),
  kind(
    "call with a customer, call with a client, customer call, client call, sales call, team call, conference call",
    "online",
    30,
    8,
    18,
    { job: true },
  ),
  kind(
    "pay rent, pay the rent, pay my rent, pay bills, pay the bills, pay the bill, pay the invoice",
    "online",
    15,
    7,
    22,
  ),
  kind("call, zoom, phone, facetime, webinar, video call, ring", "online", 30, 8, 21),
  kind(
    "post office, passport office, visa office, tax office, registry office, council office, box office, bank, parcel, package, town hall",
    "shop",
    30,
    9,
    17,
  ),
  kind(
    "groceries, grocery, shopping, supermarket, shop, pharmacy, chemist, medicine, errands, prescription, buy, dry cleaning",
    "shop",
    30,
    8,
    19.5,
  ),
  // Nobody has it an hour later because the train is late. Whoever knows how can give it.
  kind("injection, injections, insulin, eye drops", "other", 15, 6, 23, {
    weight: 3,
    firm: ["time", "today"],
  }),
  kind("run, jog, bike ride, picnic", "park", 60, 6, 20, { firm: ["who"], routine: true }),
  kind("playground, park, playdate, walk", "park", 60, 6, 20, { routine: true }),
  kind("hotel, check in, check-in", "hotel", 20, 11, 23, { firm: ["place"] }),
  kind("1:1, 1 to 1, 1 on 1, 1-1, one on one, one to one", "work", 45, 8, 18, { firm: ["who"] }),
  kind("client, customer, demo, boss, manager", "work", 45, 8, 18, { weight: 2 }),
  kind(
    "meeting, meet, review, workshop, sync, retro, planning, all hands, kick off, kick-off, kickoff, catch up, catch-up, office, brainstorm, offsite, report, deadline, marking, grading, training day",
    "work",
    45,
    8,
    18,
  ),
  kind("go to bed", "home", 30, 19, 26, { firm: ["who", "place", "today"] }),
  kind("wake up, get up, get ready, shower", "home", 20, 5, 11, { firm: ["who"], routine: true }),
  kind("bus", "station", 30, 5, 23, { firm: ["who", "place"] }),
  kind("emails, email, admin, paperwork, invoices, inbox, accounts, bookkeeping", "work", 30, 7, 21, {
    firm: ["who"],
    routine: true,
  }),
  kind("work, working", "work", 480, 6, 14, { weight: 2, firm: ["who"], routine: true }),
  kind("viewing, house viewing, flat viewing", "other", 30, 9, 18.5, { weight: 2, firm: ["place"] }),
  kind("pack, packing", "home", 45, 7, 23, { firm: ["who", "today"] }),
  kind("hour to yourself, hour alone, time alone, me time", "home", 60, 9, 21, YOURS),
  // After a night shift it is today or never.
  // Nobody puts off a baby's nap until tomorrow.
  kind("nap", "home", 90, 9, 17, { weight: 2, firm: ["today"], light: true }),
  kind("movers, removal men, removal van, moving van", "home", 240, 7, 18, { weight: 2, firm: ["place"] }),
  kind("sleep", "home", 480, 0, 24, { weight: 3, firm: ["who", "today"] }),
  kind("homework, nap, bed", "home", 45, 7, 23, YOURS),
  kind("laundry, clean, cleaning, bath, bedtime, story, tidy, garden", "home", 45, 7, 21),
];

const MATCHERS = KINDS.map((k) => ({
  kind: k,
  match: new RegExp(`(^|[^a-z0-9])(${k.words.map(literal).join("|")})s?(?![a-z0-9])`, "i"),
}));

/** On its own it is about the children. "Drop off the car" is not. */
const BARE_RUN = /^(?:drop.?off|pick.?up)$/i;

/** What people collect from a shop, and carry home in one hand or two. */
export const SMALL_THINGS =
  "cakes?|bouquets?|prescriptions?|medication|meds|suits?|dress|shirts?|jacket|coat|shoes|glasses|keys?|parcels?|packages?|dry cleaning|laundry|passports?|tickets?|laptop|phone|tablet|order|costumes?|uniform|present|gift|takeaway";
/** Not a party, whatever the cake is for: you go in, pay and leave. */
const FROM_A_SHOP = new RegExp(
    `^(?:pick(?:ing)? up|collect(?:ing)?|fetch(?:ing)?|grab(?:bing)?) (?:[\\p{L}'’-]+ ){0,3}?(?:${SMALL_THINGS}|flowers|photos|prints)(?: (?:from|at|for|in)\\b.*)?$`,
    "iu",
  ),
  ERRAND = kind("", "shop", 20, 8, 19.5);
/** For whoever types it. The planner goes by `kindOf`, which knows one word and not what it is for. */
export const errandIn = (title: string): Kind | null => (FROM_A_SHOP.test(title) ? ERRAND : null);
const known = new Map<string, Kind | null>();
/** The cake for a wedding is a cake. */
const FOR_THE_DAY =
  /\b(?:wedding|funeral|christening) (?=(?:cakes?|dress|flowers?|album|rings?|presents?|gifts?|suit|shoes|invitations?|speech)\b)/i;
/** Whoever rings the lab is on the phone, and not in the lab. */
const A_CALL =
  /^(?:call|phone|ring) .*\b(?:labs?|clinic|hospital|doctor|gp|dentist|vet|surgery|salon|hairdresser|school|nursery|airport)\b/i;
export function kindOf(given: string): Kind | null {
  const title = A_CALL.test(given) ? "Call" : given.replace(FOR_THE_DAY, "");
  let found = known.get(title);
  if (found === undefined)
    known.set(
      title,
      (found = BARE_RUN.test(title) ? KINDS[0]! : (MATCHERS.find((m) => m.match.test(title))?.kind ?? null)),
    );
  return found;
}

const DESK_WORK =
  /\b(?:deep work|focus|emails?|inbox|admin|paperwork|invoices?|accounts|bookkeeping|report|deadline|marking|grading|slides|writing|coding|essay|homework|study(?:ing)?|revis(?:e|ion|ing)|prep(?:are|aration)?)\b/i;
const TOGETHER = /\b(?:with|meeting|group|team|class|session|workshop|club|call|review|sync)\b/i;
/** Work you do alone, at any desk. Nobody else is in it, so there is nobody to call and nobody to tell. */
export const isDeskWork = (title: string) => DESK_WORK.test(title) && !TOGETHER.test(title);

export const KIND_WORDS: ReadonlySet<string> = new Set(
  KINDS.flatMap((k) => k.words.flatMap((w) => w.split(" "))),
);
