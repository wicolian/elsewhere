/**
 * What people write under eight plans when they are asked to tell all of them something. Written down before anything read
 * a wish. Every line is about a sample day with one of its troubles.
 *
 * wants: "not dad": nobody asks Dad for anything more. "keep lunch": it stays as it is. "keep lunch today": it may move, but it
 *   happens today. "keep pickup who": whoever has it keeps it. "keep dentist time": it does not move. "wait pitch": it may give way.
 *   "home 17:00": home from then on. "free 18:00": nothing from then on, "free 12:00-13:00" for that hour. "no driving".
 * Nothing in wants: this is no wish, or nobody can know which. `asks` then says that the screen has to say so.
 * happens: it is news as well, and has to change the day.
 */
export type TypedWish = {
  id: string;
  on: readonly [sample: string, shock: string];
  text: string;
  wants: string[];
  asks?: true;
  happens?: true;
};

const FEVER = ["parent", "fever"] as const,
  CAR = ["parent", "car"] as const,
  PITCH = ["parent", "pitch"] as const,
  SICK = ["parent", "sick"] as const,
  EXAM = ["student", "exam"] as const,
  STRIKE = ["student", "strike"] as const,
  STORM = ["photographer", "storm"] as const;

export const WISHES: readonly TypedWish[] = [
  { id: "not dad", on: FEVER, text: "don't ask Dad", wants: ["not dad"] },
  { id: "home by five", on: FEVER, text: "I want to be home by 5", wants: ["home 17:00"] },
  { id: "lunch stays", on: PITCH, text: "lunch stays, whatever happens", wants: ["keep lunch"] },
  { id: "not maya again", on: PITCH, text: "not Maya again", wants: ["not maya"] },
  { id: "rather not drive", on: STORM, text: "I'd rather not drive", wants: ["no driving"] },
  { id: "evening free", on: FEVER, text: "keep my evening free", wants: ["free 18:00"] },
  { id: "pitch can wait", on: FEVER, text: "the pitch can wait", wants: ["wait pitch"] },
  {
    id: "two at once",
    on: FEVER,
    text: "pls leave my dad out of this, he's done enough. and the pitch isnt that important tbh",
    wants: ["not dad", "wait pitch"],
  },
  { id: "dinner sacred", on: SICK, text: "Jo's birthday dinner is sacred!!", wants: ["keep dinner"] },
  { id: "still swim", on: PITCH, text: "leo has to get his swim in today", wants: ["keep swim today"] },
  { id: "i fetch leo", on: PITCH, text: "I want to pick Leo up myself", wants: ["keep pickup who"] },
  { id: "dentist same time", on: PITCH, text: "please don't move the dentist", wants: ["keep dentist"] },
  { id: "nothing after six", on: EXAM, text: "nothing after 6 pls im knackered", wants: ["free 18:00"] },
  { id: "hour to myself", on: PITCH, text: "need 5 to 6 for myself", wants: ["free 17:00-18:00"] },
  {
    id: "band whenever",
    on: EXAM,
    text: "band practice isn't a must, we can do it next week",
    wants: ["wait band"],
  },
  {
    id: "not kit not omar",
    on: STRIKE,
    text: "Kit and Omar shouldn't have to do anything",
    wants: ["not kit", "not omar"],
  },
  { id: "in by nine", on: EXAM, text: "have to be back home 9 at the latest", wants: ["home 21:00"] },
  {
    id: "call mum",
    on: EXAM,
    text: "whatever you do I still want to talk to mum tonight",
    wants: ["keep mum today"],
  },
  { id: "no wheel", on: CAR, text: "don't put me behind a wheel today", wants: ["no driving"] },
  {
    id: "news not a wish",
    on: FEVER,
    text: "Dad can't, he's at the hospital till 4",
    wants: [],
    happens: true,
  },
  {
    id: "a new thing",
    on: FEVER,
    text: "Jo just texted, there's a parents evening at 6",
    wants: [],
    happens: true,
  },
  {
    id: "wish and news",
    on: FEVER,
    text: "Maya is off sick now too. And I'd like to be home by four",
    wants: ["home 16:00"],
    happens: true,
  },
  { id: "a mood", on: FEVER, text: "make it nicer", wants: [], asks: true },
  { id: "somebody unknown", on: FEVER, text: "not her again please", wants: [], asks: true },
  {
    id: "no more than that",
    on: STORM,
    text: "the ceremony and the portraits stay exactly as they are",
    wants: ["keep ceremony", "keep portraits"],
  },
];

/** Nobody looks at what a reader makes of these until the work is done. */
export const WISHES_HELD: readonly TypedWish[] = [
  { id: "h1", on: SICK, text: "leave Jo alone today, it's her birthday", wants: ["not jo"] },
  { id: "h2", on: PITCH, text: "home at half 5 the latest", wants: ["home 17:30"] },
  { id: "h3", on: FEVER, text: "I am NOT cancelling on my dad, lunch happens", wants: ["keep lunch today"] },
  { id: "h4", on: EXAM, text: "I don't mind missing the flat viewing", wants: ["wait flat"] },
  { id: "h5", on: STORM, text: "no driving for me if possible", wants: ["no driving"] },
  { id: "h6", on: EXAM, text: "tonight is mine from 8 on", wants: ["free 20:00"] },
  { id: "h7", on: FEVER, text: "id rather ask jo than dad", wants: ["not dad"] },
  {
    id: "h8",
    on: STORM,
    text: "Noor has enough on her plate. And lunch isn't important",
    wants: ["not noor", "wait lunch"],
  },
  { id: "h9", on: EXAM, text: "the shift has to stay at 1, Rafa will kill me", wants: ["keep shift time"] },
  { id: "h10", on: PITCH, text: "keep 1 to 2 clear for me", wants: ["free 13:00-14:00"] },
  { id: "h11", on: FEVER, text: "Maya says she can't do the pitch after all", wants: [], happens: true },
  { id: "h12", on: PITCH, text: "surprise me", wants: [], asks: true },
  {
    id: "h13",
    on: STRIKE,
    text: "mum's call can be another day, but I'm doing the exam no matter what",
    wants: ["wait mum", "keep exam"],
  },
];
