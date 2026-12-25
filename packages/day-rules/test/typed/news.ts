import type { Typed } from "./days.ts";

const PARENT =
  "drop kids 8.30, standup 9.30, client call 11, lunch with Bea 12.30, dentist 2, pick up Leo 3.15, gym 6, dinner with Sam 7.30";
const WORKER = "shift 10-6, physio 8.30, call mum 1, football 7, drinks with Ade 9";
const OUT = "train to Bath 9.05, tour 11, lunch at the Pump Room 1, meet Nina 3, train home 5.40, film 8.15";
const said = (day: string, text: string, wrong: string[], more: Partial<Typed> = {}): Typed => ({
  who: text,
  text,
  before: day,
  now: "8:00",
  stops: [],
  wrong,
  ...more,
});

/**
 * Forty things people say when a day goes wrong, for days it knows already. Written and committed with their answers before the reader
 * saw one of them. The answers are what the sentence does to the day; `asks` where only they can know.
 * The first time: 19 right, 1 as good as our answer, 15 answered with a question, 5 taken wrong.
 */
export const SAID_LATER: readonly Typed[] = [
  said(PARENT, "dentist rang, they can only do 4.30 now", ["dentist to 16:30"]),
  said(PARENT, "Leo's school just called, he's been sick, I have to go get him", [
    "pick up leo to",
    "look after leo",
  ]),
  said(PARENT, "client wants to push to half 11", ["client call to 11:30"]),
  said(PARENT, "Bea's running 20 mins late", ["lunch to 12:50"]),
  said(PARENT, "bea has to cancel, childcare fell through", ["bea | lunch off"]),
  said(PARENT, "gym's closed for a deep clean", ["gym off"]),
  said(PARENT, "the call is going to be two hours", ["client call to 11:00-13:00"]),
  said(PARENT, "car's making a funny noise and the garage says don't drive it", ["rides slower"]),
  said(PARENT, "Sam's stuck in Berlin, no flights til tomorrow", ["sam | dinner off"]),
  said(PARENT, "standup is now at 10", ["standup to 10:00"]),
  said(PARENT, "restaurant lost our booking", [], { asks: ["restaurant"] }),
  said(PARENT, "dentist is running about 40 minutes behind", ["dentist | 14:40"]),
  said(PARENT, "can't do lunch anymore, too much on", ["lunch off"]),
  said(PARENT, "I need to be home by 6, babysitter's bailed", ["?you home", "babysitter"]),
  said(PARENT, "school closes at 1 today because of the heating", ["pick up leo to 13:00"]),
  said(PARENT, "everything's an hour later because the clocks changed", [], { asks: ["clocks"] }),
  said(PARENT, "got a parking ticket", [], { asks: ["parking"] }),
  said(PARENT, "boss has just dropped a meeting on me at 2", ["new meeting 14:00 | dentist"], {
    stops: ["?14:00 meeting"],
  }),
  said(WORKER, "they've cut my shift, only 10 til 2 now", ["shift to 10:00-14:00"]),
  said(WORKER, "bus never showed up", ["you until | rides slower"]),
  said(WORKER, "manager's asked if I can start at 9", ["shift to 9:00"]),
  said(WORKER, "physio has a cancellation, can I come at 8.10", ["physio to 8:10"]),
  said(WORKER, "done my ankle in at the weekend and it's got worse", ["you home"]),
  said(WORKER, "footy's off, pitch is frozen", ["football off"]),
  said(WORKER, "Ade can't make it til 10", ["ade until 22:00 | drinks to 22:00"]),
  said(WORKER, "kept behind until 7.30", ["19:30"]),
  said(WORKER, "I'm not going to make football", ["football off"]),
  said(WORKER, "power's out at work so they've sent us home", ["shift off"]),
  said(WORKER, "mum's not picking up", [], { asks: ["mum"] }),
  said(WORKER, "swapped with Dan, I'm on 2-10 instead", ["shift to 14:00-22:00"]),
  said(OUT, "9.05 is cancelled, next one 9.35", ["train to bath to 9:35"]),
  said(OUT, "the 5.40's been cancelled", ["train home off"]),
  said(OUT, "missed the train", ["train to bath off"]),
  said(OUT, "tour has been moved forward to 10.30", ["tour to 10:30"]),
  said(OUT, "Nina says 4 is better", ["nina to 16:00"]),
  said(OUT, "pump room is fully booked", ["lunch off"]),
  said(OUT, "no trains back after 4", ["train home"]),
  said(OUT, "signal failure at Swindon, 45 minute delays", ["rides slower | train to"]),
  said(OUT, "the film starts at 7.45 not 8.15", ["film to 19:45"]),
  said(OUT, "it's hammering down so the tour's called off", ["tour off"]),
];
