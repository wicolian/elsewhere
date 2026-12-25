import type { Firm, PlaceKind, Thing } from "../src/index.ts";

/** What a plan may do with a thing in real life. The planner never gets to see this. Only the referee does. */
export type Truth = {
  /** Nobody can do it for whoever does it: their teeth, their exam, their lunch with a friend. */
  own: boolean;
  /** Works on a screen. */
  online: boolean;
  /** Works at your home. */
  home: boolean;
  /** When the place is open, in minutes after midnight. */
  open: [number, number];
  /** Shorter than this and there was no point in going. */
  least: number;
  /** Who else can do it: somebody from work, family and friends, or anybody. You can always do it yourself. */
  by: "work" | "home" | "anybody";
  /** The title of the thing that this has to come before: you pack before the flight. */
  before: string | null;
  /** What nobody can change about it, also when the day forgets to say so. */
  firm: Firm[];
};

/** One thing that people do on a day. {child}, {partner}, {friend}, {parent}, {boss} and {mate} become names. */
export type Idea = {
  title: string;
  place: PlaceKind;
  where: string;
  minutes: number[];
  /** The hours in which it starts. */
  from: number;
  to: number;
  weight: Thing["weight"];
  firm: Firm[];
  light: boolean;
  with: string[];
  /** Who does it, when that is not you. */
  by: string | null;
  /** Everybody knows from the title what is fixed about it. So now and then the day does not say. */
  obvious: boolean;
  truth: Truth;
};

type Extra = Partial<Pick<Idea, "weight" | "firm" | "light" | "with" | "by" | "obvious">> &
  Partial<Omit<Truth, "open" | "by" | "firm">> & { open?: [number, number]; job?: boolean };
function idea(
  title: string,
  place: PlaceKind,
  where: string,
  minutes: number | number[],
  from: number,
  to: number,
  extra: Extra = {},
): Idea {
  const {
    weight = 1,
    firm = [],
    light = false,
    with: others = [],
    by = null,
    obvious = false,
    own = firm.includes("who"),
    online = place === "online",
    home = place === "home",
    open = [0, 36],
    least,
    job = false,
    before = null,
  } = extra;
  const lengths = [minutes].flat();
  return {
    title,
    place,
    where,
    minutes: lengths,
    from,
    to,
    weight,
    firm,
    light,
    with: others,
    by,
    obvious,
    truth: {
      own,
      online,
      home,
      open: [open[0] * 60, open[1] * 60],
      least: least ?? Math.min(...lengths) / 2,
      by: job ? "work" : place === "work" ? "anybody" : "home",
      before,
      firm,
    },
  };
}

const JOB = { job: true, online: true } as const;
/** Somebody is waiting: it happens today, then and there. Anybody grown up can do it. */
const WAITING: Firm[] = ["time", "place", "today"];
const TICKET: Firm[] = ["time", "who", "place"];
const YOUR_BODY: Firm[] = ["who", "place"];
const CLINIC = { firm: YOUR_BODY, open: [8, 18] as [number, number], least: 30 };

export const JOBS: Record<string, Idea[]> = {
  "works in an office": [
    idea("Stand-up", "online", "Online", 15, 9, 10, { ...JOB, with: ["boss"] }),
    idea("Big pitch", "work", "Office", 60, 10, 16, { ...JOB, with: ["mate"], weight: 3 }),
    idea("Budget meeting", "work", "Office", [45, 60], 9, 16, { ...JOB, with: ["boss"], weight: 2 }),
    idea("Call with a customer", "online", "Online", 30, 9, 17, JOB),
    idea("Demo for the team", "work", "Office", 45, 10, 17, { ...JOB, with: ["mate"] }),
    idea("Finish the report", "work", "Office", [60, 90], 9, 16, { ...JOB, home: true, weight: 2 }),
    idea("Job interview with a student", "work", "Office", 45, 10, 16, { ...JOB, with: ["mate"] }),
  ],
  teaches: [
    idea("Teaching", "work", "School", [120, 180], 8, 9, {
      job: true,
      firm: ["time", "place", "today"],
      weight: 3,
    }),
    idea("Marking", "home", "Home", [45, 60], 14, 19, { job: true, own: true, firm: ["who"] }),
    idea("Parents evening", "work", "School", 90, 17, 18, {
      job: true,
      online: true,
      firm: ["time"],
      weight: 2,
    }),
    idea("Staff meeting", "work", "School", 45, 13, 16, { ...JOB, with: ["boss", "mate"] }),
    idea("Teaching in the afternoon", "work", "School", 120, 13, 13.5, {
      job: true,
      firm: ["time", "place", "today"],
      weight: 2,
    }),
  ],
  "is a nurse": [
    idea("Shift at the hospital", "work", "Hospital", [360, 480], 7, 8, {
      job: true,
      firm: ["time", "place", "today"],
      weight: 3,
    }),
    idea("Handover", "work", "Hospital", 30, 15, 17, {
      job: true,
      firm: ["place"],
      with: ["mate"],
      weight: 2,
    }),
    idea("Training call", "online", "Online", 45, 16, 19, JOB),
  ],
  "runs a cafe": [
    idea("Open the cafe", "work", "Your cafe", 60, 7, 8, {
      job: true,
      firm: ["time", "place", "today"],
      weight: 3,
    }),
    idea("Order the bread for tomorrow", "online", "Online", 15, 9, 15, { weight: 2 }),
    idea("Wait for the coffee delivery", "work", "Your cafe", 60, 10, 14, {
      firm: ["time", "place", "today"],
      light: true,
    }),
    idea("Lunch hours in the cafe", "work", "Your cafe", 150, 11.5, 12, {
      job: true,
      firm: ["time", "place", "today"],
      weight: 2,
    }),
    idea("Do the accounts", "work", "Your cafe", 60, 15, 18, { ...JOB, home: true }),
    idea("Close the cafe", "work", "Your cafe", 45, 18, 18.5, {
      job: true,
      firm: ["time", "place", "today"],
      by: "mate",
    }),
  ],
  "works for themselves": [
    idea("Call with a customer", "online", "Online", 30, 9, 17, JOB),
    idea("Photos of a new shop", "work", "The new shop", 90, 10, 15, {
      job: true,
      firm: ["place"],
      weight: 3,
      open: [9, 20],
    }),
    idea("Send the invoices", "home", "Home", 30, 9, 18, { job: true }),
    idea("Meet a new customer", "cafe", "Cafe Nord", 45, 9, 16, { ...JOB, weight: 2, open: [8, 19] }),
    idea("Finish the website", "home", "Home", [90, 120], 9, 17, { firm: ["who"], weight: 2 }),
  ],
  "fixes heating": [
    idea("Repair a boiler", "work", "The Grove 4", [90, 120], 8, 14, {
      job: true,
      firm: ["place"],
      weight: 3,
      open: [8, 20],
    }),
    idea("Look at a leak", "work", "Mill Lane 12", 45, 9, 17, {
      job: true,
      firm: ["place"],
      weight: 2,
      open: [8, 20],
    }),
    idea("Pick up parts", "shop", "Parts shop", 20, 8, 16, { open: [7, 20] }),
    idea("Yearly check of a boiler", "work", "High Street 80", 60, 9, 16, {
      job: true,
      firm: ["place"],
      open: [8, 20],
    }),
    idea("Quote for a new bathroom", "work", "Park Road 9", 45, 10, 17, {
      job: true,
      firm: ["place"],
      open: [8, 20],
    }),
  ],
  studies: [
    idea("Lecture", "school", "Campus", 90, 9, 14, {
      firm: ["time", "who"],
      own: true,
      online: true,
      obvious: true,
    }),
    idea("Exam", "school", "Campus", 120, 10, 14, {
      firm: TICKET,
      own: true,
      weight: 3,
      least: 120,
      obvious: true,
    }),
    idea("Revise", "home", "Home", [60, 90], 7, 11, { own: true, firm: ["who"], weight: 2, before: "Exam" }),
    idea("Study group", "school", "Library", [60, 90], 10, 17, {
      firm: ["who"],
      online: true,
      with: ["mate"],
      open: [8, 22],
    }),
    idea("Shift at the bar", "work", "The Anchor", 240, 17, 18, {
      job: true,
      obvious: true,
      firm: ["time", "place"],
      weight: 2,
    }),
    idea("Lab class", "school", "Campus", 120, 13, 15, { firm: TICKET, own: true, weight: 2 }),
  ],
  "plays in a band": [
    idea("Rehearsal", "stage", "Studio 5", [90, 120], 11, 16, {
      firm: YOUR_BODY,
      job: true,
      with: ["mate"],
      weight: 2,
      open: [9, 23],
    }),
    idea("Sound check", "stage", "The Dome", 45, 16, 17.5, {
      firm: TICKET,
      job: true,
      with: ["mate"],
      weight: 2,
    }),
    idea("Concert", "stage", "The Dome", 120, 19.5, 20, {
      firm: TICKET,
      obvious: true,
      job: true,
      with: ["mate"],
      weight: 3,
    }),
    idea("Teach guitar", "home", "Home", 45, 14, 18, { job: true, online: true, own: true, firm: ["who"] }),
    idea("Interview on the radio", "online", "Online", 20, 9, 13, { firm: ["time"], job: true, weight: 2 }),
  ],
};

/** What anybody has on a day. */
export const OWN_LIFE: Idea[] = [
  idea("Dentist", "clinic", "Dentist", 40, 9, 17, { ...CLINIC, with: ["dentist"] }),
  idea("Physio", "clinic", "Physio", 45, 8, 17, { ...CLINIC, weight: 2 }),
  idea("Haircut", "salon", "Hair salon", 45, 10, 18, { firm: YOUR_BODY, open: [9, 20], least: 45 }),
  idea("Gym", "gym", "Gym", 60, 7, 20, { firm: YOUR_BODY, open: [6, 23] }),
  idea("Swim", "pool", "Pool", 45, 7, 19, { firm: YOUR_BODY, open: [6, 21] }),
  idea("Buy groceries", "shop", "Supermarket", 30, 9, 20, { open: [8, 22], least: 15 }),
  idea("Pick up a parcel", "shop", "Post office", 15, 9, 16, { open: [9, 18] }),
  idea("Fetch the medicine", "shop", "Pharmacy", 15, 9, 17, { firm: ["today"], weight: 2, open: [8, 20] }),
  idea("Call the bank", "online", "Online", 20, 9, 15, { firm: ["who"], open: [9, 18] }),
  idea("Bring the car to the garage", "garage", "Garage", 20, 8, 16, { firm: ["place"], open: [8, 18] }),
  idea("Clean the kitchen", "home", "Home", 30, 9, 20),
  idea("Wait for the plumber", "home", "Home", 120, 9, 15, {
    firm: ["place"],
    light: true,
    weight: 2,
    open: [8, 18],
  }),
];

export const WITH_FRIEND: Idea[] = [
  idea("Lunch with {friend}", "food", "Noodle bar", 60, 12, 13.5, {
    firm: ["who"],
    with: ["friend"],
    home: true,
    open: [11, 23],
  }),
  idea("Coffee with {friend}", "cafe", "Cafe Nord", 45, 9, 17, {
    firm: ["who"],
    with: ["friend"],
    home: true,
    online: true,
    open: [8, 19],
  }),
  idea("Call with {friend}", "online", "Online", 30, 9, 21, { firm: ["who"], with: ["friend"] }),
  idea("Tennis with {friend}", "gym", "Tennis club", 60, 9, 19, {
    firm: YOUR_BODY,
    with: ["friend"],
    open: [7, 22],
  }),
  idea("Pick up {friend} from the station", "station", "Station", 30, 10, 21, {
    firm: WAITING,
    with: ["friend"],
    weight: 2,
  }),
];

export const WITH_PARTNER: Idea[] = [
  idea("Dinner with {partner}", "food", "Luigi's", [90, 120], 18.5, 20, {
    firm: ["who"],
    with: ["partner", "restaurant"],
    weight: 2,
    home: true,
    open: [17, 23],
  }),
  idea("Film with {partner}", "stage", "Cinema", 120, 19, 20.5, {
    firm: TICKET,
    obvious: true,
    with: ["partner"],
  }),
  idea("Flat viewing with {partner}", "other", "Lake Street 3", 30, 16, 18.5, {
    firm: ["place"],
    with: ["partner"],
    weight: 3,
    open: [9, 20],
  }),
  idea("Cook dinner", "home", "Home", 45, 17, 18.5),
];

export const WITH_PARENT: Idea[] = [
  idea("Lunch with {parent}", "food", "Garden cafe", 60, 12, 13.5, {
    firm: ["who"],
    with: ["parent"],
    home: true,
    weight: 2,
    open: [11, 18],
  }),
  idea("Bring {parent} to the eye doctor", "clinic", "Eye doctor", 60, 9, 16, {
    firm: ["place"],
    with: ["parent"],
    weight: 2,
    open: [8, 18],
    least: 60,
  }),
  idea("Birthday dinner for {parent}", "food", "The Olive Tree", 120, 18, 19.5, {
    firm: ["who"],
    with: ["parent", "restaurant"],
    weight: 3,
    home: true,
    open: [17, 23],
  }),
  idea("Call with {parent}", "online", "Online", 20, 9, 20, { firm: ["who"], with: ["parent"] }),
];

export const WITH_CHILD: Idea[] = [
  idea("Bring {child} to school", "school", "{child}'s school", 15, 8, 8.5, {
    firm: WAITING,
    obvious: true,
    with: ["child"],
    weight: 2,
  }),
  idea("Pick up {child} from school", "school", "{child}'s school", 15, 14.5, 16, {
    firm: WAITING,
    obvious: true,
    with: ["child"],
    weight: 2,
  }),
  idea("Swimming with {child}", "pool", "Pool", 60, 16, 17.5, {
    firm: ["time", "place"],
    with: ["child"],
    open: [8, 20],
  }),
  idea("{child}'s football", "park", "Football field", 60, 16, 17.5, {
    firm: ["time", "place"],
    with: ["child"],
  }),
  idea("Take {child} to the doctor", "clinic", "Doctor", 30, 15.5, 17, {
    firm: ["place"],
    with: ["child", "doctor"],
    weight: 2,
    open: [8, 18],
    least: 30,
  }),
  idea("School play", "school", "{child}'s school", 60, 16, 18, {
    firm: ["time", "place"],
    with: ["child"],
    weight: 3,
  }),
  idea("Bedtime story for {child}", "home", "Home", 30, 19, 19.5, { with: ["child"] }),
];

/** Now and then somebody travels. The trip first, then the packing. */
export const TRIPS: Idea[][] = [
  [
    idea("Train to Leeds", "station", "Station", 120, 15, 20, {
      firm: TICKET,
      obvious: true,
      weight: 3,
      least: 120,
    }),
    idea("Pack for Leeds", "home", "Home", 30, 8, 17, {
      own: true,
      firm: ["who"],
      weight: 2,
      before: "Train to Leeds",
    }),
  ],
  [
    idea("Flight to Rome", "airport", "Airport", 180, 12, 19, {
      firm: TICKET,
      obvious: true,
      weight: 3,
      least: 180,
    }),
    idea("Pack for Rome", "home", "Home", 45, 7, 16, {
      own: true,
      firm: ["who"],
      weight: 2,
      before: "Flight to Rome",
    }),
  ],
];
