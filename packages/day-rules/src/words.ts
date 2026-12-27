import { literal } from "./literal.ts";
import { KIND_WORDS, SMALL_THINGS } from "./kinds.ts";
import { HOME } from "./types.ts";
import type { Day, Minute, Person, Thing } from "./types.ts";

/** 900 becomes "3 pm", 690 becomes "11:30 am". */
export function clock(minute: Minute): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  if (m === 720) return "noon";
  if (m === 0) return "midnight";
  const hour = Math.floor(m / 60) % 12 || 12;
  return `${hour}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m < 720 ? "am" : "pm"}`;
}

export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const noStop = (sentence: string) => sentence.trim().replace(/[.!]+$/, "");
/** "Dad", "Dad and Jo", "Dad, Jo and Maya". */
export const list = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

export const personOf = (day: Day, key: string | null): Person | undefined =>
  day.people.find((p) => p.key === key);
export const nameOf = (day: Day, key: string | null): string => {
  const person = personOf(day, key);
  return !person ? "nobody" : person.role === "you" ? "you" : person.name;
};

/** "The baby" is the baby in the middle of a sentence, and "Your boss" your boss. */
export const inside = (name: string) =>
  name.replace(/^(?:The|Your|My|Our)(?= )/, (first) => first.toLowerCase());
export const whoIn = (day: Day, key: string | null): string => inside(nameOf(day, key));

/** Family and friends. Not you, and not the restaurant. */
export const isDear = (day: Day, who: string | null): boolean => {
  const person = personOf(day, who);
  return person?.side === "home" && (person.role === "adult" || person.role === "child");
};

/** The planner asks the same about the same few titles all the time. */
export function byTitle(ask: (title: string) => boolean): (title: string) => boolean {
  const known = new Map<string, boolean>();
  return (title) => {
    let answer = known.get(title);
    if (answer === undefined) known.set(title, (answer = ask(title)));
    return answer;
  };
}

const VERBS = new Set(
  (
    "pick drop look watch call phone buy take walk meet finish get collect fetch bring send write visit return clean cook make " +
    "teach open close repair feed wait pack fix water ring see do go help prepare post pay mind babysit book order wash plan read study bake tidy hand " +
    "prep print sign give grab run renew file submit practise revise drive fit move set hang mow build change shop work paint hoover vacuum wrap invoice iron deliver interview let be email publish upload forward reply respond ship restock stock test debug update install charge load unload sell measure plant weed trim pump refill replace unpack sew knit draft edit translate record rehearse apply register host solder weld"
  ).split(" "),
);
const VERB_NEXT = /^(with|from|for|about|and|at|on|in|of|through)$/;
/** "Pack for the trip" is something you do. "Call with Mum" and "walk with Jo" are things you are at. */
const NEEDS_NOTHING =
  /^(be|wait|look|pack|cook|bake|clean|tidy|shop|study|revise|prepare|practise|work|meet)$/;
/** A book club books nothing, and a post office posts nothing. */
const NOT_DOING =
  /^(be(?! with| at )|interview (?!an? |the |my )|work (?!with|from|for|on|at|in)|study (group|session|hall|leave)|book (club|group|fair|launch|signing)|post office|run club|return (flight|train|trip)|phone (?:calls?|shop|bill|repairs?|interview|screen|upgrade|contract|meeting)|watch party|call cent|set design|paint (job|shop|party|class|night)|grab (?:rails?|bars?|handles?)|fit (?:note|test|club|session|check|out)|invoice (review|run|meeting|check)|iron man|feed (?:delivery|order|store|merchant)|(?:email|publish|upload|forward) (?!(?:the|a|an|my|our|your) ))/i;

const BASE: Record<string, string> = {
  taking: "take",
  bringing: "bring",
  dropping: "drop",
  picking: "pick",
  collecting: "collect",
  fetching: "fetch",
  getting: "get",
  looking: "look",
  babysitting: "babysit",
  minding: "mind",
  driving: "drive",
  walking: "walk",
  teaching: "teach",
  visiting: "visit",
  returning: "return",
};
/** "Taking baby to nursery" is the same as "take baby to nursery". But a driving lesson drives nobody. */
export const asVerb = (title: string) =>
  title.replace(
    /^(?:(taking|bringing|dropping|picking|collecting|fetching|getting|looking(?= after)|babysitting|minding|teaching(?! (?:assistant|practice|union|hospital|staff|job|interview|course|meeting|award|prep)\b)|visiting(?! (?:hours?|nurse|time)\b)|returning)|(driving|walking)(?= .*\b(?:to|from|home)\b))(?= )/i,
    (verb) => BASE[verb.toLowerCase()]!,
  );

/** "Lunch the day before" and "around the lake" do nothing. */
const BEFORE_THE =
  /^(?:with|from|for|about|and|into|onto|over|under|around|round|near|off|through|across|along|past|behind|beyond|between|before|after|during|all|both|half|what|when|where|breakfast|lunch|dinner|brunch|tea|walking|running|driving|going|being|having|seeing|meeting|beat|love|raising|minding|facing|phantom)$/;

/** "Pick up Leo" is something you do. "Call with Mum" and "Dentist" are things you are at. */
export const isAction = byTitle((given) => {
  const title = asVerb(given);
  // He repairs it, and nobody repairs him.
  if (/^(?:repair|delivery|clean|fix) ?(?:man|guy|men|people|person|woman|lady)\b/i.test(title)) return false;
  const [first = "", second] = title.toLowerCase().split(/\s+/);
  if (NOT_DOING.test(title)) return false;
  // "Deliver and fit the wardrobe"
  if (VERBS.has(first) && andWhat(title)) return true;
  if (
    /^(?:hand in|sign for|sort out|sign up for|catch up with|rehearse with|practise with|practice with|be at|leave for|put (?:out|away|up|on)|groom(?!['’]s)|milk (?:the|cows?)) \S/i.test(
      title,
    )
  )
    return true;
  if (second === undefined) return NEEDS_NOTHING.test(first) && first !== "look" && first !== "work";
  // "Ship the login fix": what is done to the, or to my, is done by somebody.
  if (/^(?:the|my|our|your)$/.test(second) && /^[a-z]{3,}$/.test(first) && !BEFORE_THE.test(first))
    return true;
  return VERBS.has(first) && (!VERB_NEXT.test(second) || NEEDS_NOTHING.test(first));
});
/** The second thing they do in "deliver and fit the wardrobe" and "bake and ice the cake". "Drop keys and parcel" has none. */
const andWhat = (title: string) => {
  const [, second = "", next = ""] =
    /^\S+(?: (?:up|off|out|in|on|away))? and (\S+) (\S+)/.exec(title.toLowerCase()) ?? [];
  return VERBS.has(second) ||
    (/^[a-z]{3,}$/.test(second) && /^(?:the|an?|my|our|your|his|her|their)$/.test(next))
    ? second
    : null;
};
/** Bringing somebody or something from one place to another. */
export const isLift = (title: string) =>
  /^(?:pick|collect|fetch|drop|take|get|bring|drive)\b/i.test(asVerb(title));
/** Something it does not matter who does it, as long as somebody does. */
export const isErrand = byTitle(
  (title) =>
    isAction(title) &&
    /^(?:pick|collect|fetch|drop|take|get|bring|drive|walk|look|watch|mind|babysit|help|feed|water|wash|clean|tidy|cook|bake|mow|buy|shop|order|return|post|send|print|hand|give|fix|deliver(?!.* (?:talk|speech|keynote|presentation|lecture|pitch|training|workshop|seminar|baby))|hang|build|wait)\b/i.test(
      asVerb(title),
    ),
);
/** "Leo's dentist" is just "Dentist" once you know that it is Leo who goes. */
export const childless = (title: string, child: Person) => {
  const short = without(title, child.name).replace(
    new RegExp(`^${literal(child.name)}['’]s? (?=\\S)`, "i"),
    "",
  );
  return short === title ? title : upper(short);
};

const COMMON = new Set([
  ...KIND_WORDS,
  ...(
    "big birthday family party band flat hotel photos statistics team weekly monthly quarterly work revision " +
    "quote handover yearly annual urgent staff sound lab medicine fridge machine inspection delivery tour shift bread parts heating " +
    "maths history science first last second third fourth fifth final new old quick long short early late spare the a an my our board project product " +
    "sales design surprise piano guitar violin eye job dress cake hair car dog cat pet baby house home garden kids kid children blood ear foot back " +
    "skin passport bike boiler window kitchen bathroom furniture phone laptop computer internet tax visa mortgage insurance council street market flower flowers book books poker chess " +
    "quiz karaoke wine beer food cooking cheese ice bowling boxing running cycling climbing hiking rugby golf hockey volleyball netball surf ski skating drama art pottery painting singing drum drums " +
    "language french spanish english german italian latin physics chemistry biology geography music law medical dental mental health business marketing budget strategy security data code sprint customer partner supplier " +
    "investor press media podcast radio video photo film charity volunteer community neighbourhood residents summer winter spring autumn christmas easter halloween engagement baby shower hen stag leaving farewell " +
    "welcome housewarming graduation retirement memorial rehearsal evening morning afternoon night lunchtime online group private public local open double extra half full free fire emergency annual daily florist baker butcher tailor jeweller caterer photographer lawyer solicitor banker accountant notary printer " +
    "knee hip shoulder ankle hand heart parent-teacher parents hospital client candidate exam " +
    "deep focus faculty site library museum gallery zoo aquarium beach theme shops bakery uni university college campus chem court jury embassy estate broadband removal chimney " +
    "tapas soup takeaway barbecue bbq bowls bridge bingo matinee orchestra brass carol nativity soundcheck crew speech wrap table five six escape allotment buggy toddler brownies cubs scouts " +
    "grab rail doctor smear x-ray flu ultrasound antenatal vaccine bloods tattoo manicure lashes brows personal oil tyre tire van taxi cab checkout keys results survey stock stocktake ward portfolio thesis viva crit critique " +
    "desk sleep rest respite teacher parent parents mother father neighbour neighbor " +
    "repairman engineer technician locksmith plumber electrician glazier roofer handyman courier installer fitter surveyor mechanic man guy recovery repair camera cable sofa washing gas alarm carpet " +
    "user users class classes lecture lectures lab labs seminar essay deadline deploy release handball basketball netball baseball softball squash athletics fencing ballet bed nap injection insulin buns loaves dough oven kiln stove shed roof fence loft attic cellar pantry deal swap talk speech visit visits visitor check checks round rounds order orders pickup dropoff load loading stall fair fete meal snacks picnic barbecue grave cemetery mass vigil choir band gig opening closing opera play pantomime puppet magic face hearing scan physio podiatrist orthodontist hygienist chiropractor osteopath acupuncture swim meet race marathon relay regatta tournament final semi trial trials audition casting fitting tasting viewing valuation tenancy lease keys deposit council planning permit licence pension benefits job jobcentre shiftwork overtime rota roster training induction onboarding appraisal deploy release standup stand-up retro demo interview interviews rent landing page wireframe wireframes slides report invoice invoices emails email parcel package recital meds prescription market stall shop supervisor manager footy bins laundry pediatrician paediatrician flour fish feed milk doors critic farm barn cattle horse pony cleaner cleaners carer groom bride best guests wholesaler tablets patients deliveries skip airport logo assembly trailer stats in-laws leave lock daughter son wife husband friend student owner trailer hen hens hay rubbish recycling restock deck sketch sketches studio cafe café fun local swim bath burnt"
  ).split(" "),
]);
/** Words end like this, and names hardly ever do: coaching, presentation, counsellor, mammogram. */
const ENDS_LIKE_A_WORD = /^[a-z]{3,}(?:ing|tion|sion|ness|ics|ist|ship|ology|gram|scopy|ellor|itian|graphy)$/;
const isCommon = (word: string) => COMMON.has(word) || ENDS_LIKE_A_WORD.test(word);
const BARE_FIRST =
  /^(lunch|dinner|breakfast|brunch|supper|coffee|tea|drinks|church|work|revision|homework|groceries|errands|therapy|physio|yoga|pilates|ballet|football|soccer|tennis|cricket|basketball|karate|judo|choir|bedtime|date|(?!(?:meeting|briefing|viewing|wedding|morning|evening|fitting|hearing|tasting|christening|opening|booking)$)\w+ing|\S+['’]s?|mr|mrs|ms|miss|dr)$/;
/** "The swimming lesson", "the breakfast meeting" */
const EVENT_LAST =
  /^(?!\S+['’]s? )\S+ (?:lesson|class|test|meeting|session|match|appointment|party|club|rush|service|shift)$/;
const BARE_LAST =
  /(^|\s)(practice|training|school|pizza|curry|sushi|yoga|coffee|homework|shopping|prep|sleep)$/;

/** "Doctor's" is about the doctor. */
const ofWhom = (word: string) => word.replace(/s?['’]s?$/, "");
/** Lower case at the start, unless the word looks like a name. */
const soften = (title: string) => {
  const first = title.split(/\s+/)[0]!,
    low = first.toLowerCase();
  // The GP and the MOT are written like that everywhere.
  if (/^[A-Z]{2,3}$/.test(first)) return title;
  return isCommon(low) || isCommon(ofWhom(low)) ? low + title.slice(first.length) : title;
};
const withArticle = (title: string) => {
  const soft = soften(title)
    .replace(/\b(pick) (up)$/i, "$1-$2")
    .replace(/\b(drop) (off)$/i, "$1-$2");
  const first = soft.split(/\s+/)[0]!.toLowerCase();
  const head = soft.split(/ (?:with|at|for|to|of) /)[0]!.toLowerCase();
  const own =
    /^(the|a|an|my|our|your|his|her|their|next|some)$/.test(first) ||
    /^(?:last night|tonight)['’]s /i.test(soft);
  // Ella's party, but the doctor's appointment. Lunch, but the lunch rush.
  const isBare =
    BARE_FIRST.test(first) && !(ofWhom(first) !== first && isCommon(ofWhom(first))) && !EVENT_LAST.test(head);
  if (own) return soft[0]!.toLowerCase() + soft.slice(1);
  return isBare || BARE_LAST.test(head) ? soft : `the ${soft}`;
};

const IRREGULAR: Record<string, string> = { do: "does", go: "goes", be: "is" };
const thirdPerson = (verb: string) =>
  IRREGULAR[verb] ??
  (/(s|x|z|ch|sh)$/.test(verb)
    ? `${verb}es`
    : /[^aeiou]y$/.test(verb)
      ? `${verb.slice(0, -1)}ies`
      : `${verb}s`);
const gerund = (verb: string) =>
  /ie$/.test(verb)
    ? `${verb.slice(0, -2)}ying`
    : /[^be]e$/.test(verb)
      ? `${verb.slice(0, -1)}ing`
      : /^(?:[^aeiou]*[aeiou][bdgmnprt]|babysit|submit|begin|forget|commit)$/.test(verb)
        ? `${verb}${verb.slice(-1)}ing`
        : `${verb}ing`;
/** People write "drop car at garage" and "pick up birthday cake", and say it with every "the". */
const OWNED = new RegExp(
    `^(?:${SMALL_THINGS}|car|van|bike|motorbike|dogs?|cats?|puppy|baby|twins|kids?|children|boys|girls|bins?|plants|buggy|kitchen|bathroom|bedroom|house|flat|garden|lawn|oven|fridge|boiler|sink|windows?|dishes|class|lesson|seminar|workshop|lecture|exam|test|essay|report|thesis|dissertation|contract|invoices?|school run|shopping|speech|landlord|landlady|bank|doctor|dentist|gp|vet|plumber|electrician|garage|client|accountant|lawyer|solicitor|agent|insurance|council|school|nursery|hairdresser|builder|caterer|florist|photographer|bride|venue|airline)$`,
    "i",
  ),
  VISITED =
    "(?:garage|mechanic|vets?|dentist|doctor|hospital|clinic|airport|station|(?:dry )?cleaners?|tailor|bakery|baker|butcher|barber|hairdresser|optician|jeweller|florist|pharmacy|chemist|post office|bank|library|shops?|supermarket|gym|pool|park|office|party|hotel|restaurant|salon|venue|kennels?)";
const DOES_TO =
    /^((?:pick|collect|fetch|drop|take|get|bring|return|walk|feed|wash|water|clean|tidy|fix|repair|mow|deliver|post|wrap|watch|mind|teach|give|do|run|call|ring|visit|meet|look after|write|finish|send|print|submit)(?: (?:up|off|out|back|in|round))?) (.+)$/i,
  UNTIL_WHERE =
    / (?:up|off|over|round|back|home|at|from|to|for|with|in|into|on|by|of|about|before|after|and)\b/i,
  HAS_ONE =
    /^(?:the|a|an|my|our|your|his|her|their|this|that|some|any|all|both|two|three|four|five|next)$|\d|['’]s?$/i,
  NO_ARTICLE_THERE = new RegExp(
    `(?<= (?:at|to|from|in|into)) (?=${VISITED}(?:$| (?:at|for|with|before|after)\\b))`,
    "g",
  );
/** What they do it to gets its "the" when it is one thing everybody can point at. Leo, milk and yoga get none. */
function withTheirThe(title: string): string {
  const [, does, rest] = DOES_TO.exec(title) ?? [];
  if (!does || !rest) return title;
  const words = rest.split(UNTIL_WHERE)[0]!.split(/\s+/),
    isWhole = (from: number) => OWNED.test(words.slice(from).join(" "));
  const isIt = isWhole(words.length - 1) || isWhole(words.length - 2);
  // "Ada" in "pick up Ada birthday cake" says whose it is.
  const isNamed = words.slice(0, -1).some((word) => /^\p{Lu}/u.test(word) && !isCommon(word.toLowerCase()));
  return isIt && !HAS_ONE.test(words[0]!) && !isNamed ? `${does} the ${soften(rest)}` : title;
}
const said = (title: string) => withTheirThe(title).replace(NO_ARTICLE_THERE, " the ");
const onVerb = (title: string, change: (verb: string) => string) => {
  const what = asVerb(title),
    second = andWhat(what);
  const [first = "", ...rest] = (second ? what : said(what)).split(/\s+/);
  // "Delivering and fitting the wardrobe"
  if (second) rest[rest.indexOf("and") + 1] = change(second);
  return [change(first.toLowerCase()), ...rest].join(" ");
};

/** The thing as a noun: "the dentist", "lunch with Dad", "picking up Leo". The class you teach is a class. */
export function nameThing(thing: Pick<Thing, "title">): string {
  const title = thing.title
    .replace(NAMED_TWICE, "$<place>")
    .replace(FAMILY, (one) => `your ${one.toLowerCase()}`);
  // "Going for a run", "keeping the flat quiet"
  return isAction(title) || /^(?:go|keep|stay) \S/i.test(title)
    ? onVerb(title, gerund).replace(/^teaching (?=the )/, "")
    : withArticle(title);
}
/** "Daughter's recital", "pick up son from football": it is your daughter, and your son. */
const FAMILY =
  /(?<=^|^(?:pick up|drop off|drop|collect|fetch|take|bring|meet|call|ring|see) |(?:dinner|lunch|breakfast|brunch) with )(?:daughter|son|wife|husband|sister|brother)\b(?!-)/i;
/** Dinner at Jo's school is with Jo. */
const NAMED_TWICE = /(?<place>\b(?:at|to) (?<who>\p{L}+)['’]s\b.*) with \k<who>$/iu;

const SINGULAR = /(ss|us|is|ics|pilates|bowls|tennis|maths|swimming lessons)$/;
const MANY: Record<string, string> = { is: "are", goes: "go", does: "do", has: "have" };
/** "Lunch waits", but "the party photos wait". Give the verb as it is for one thing. */
export function agree(thing: Pick<Thing, "title">, verb: string): string {
  const head = thing.title
    .split(/ (?:with|at|for|to|of|in|on|from|by|near|about|before|after) /)[0]!
    .toLowerCase();
  if (isAction(thing.title) || !/s$/.test(head) || /['’]s$/.test(head) || SINGULAR.test(head)) return verb;
  return MANY[verb] ?? verb.replace(/s$/, "");
}

/** The thing as something you do: "pick up Leo", or null when you are only at it. */
export const doThing = (thing: Pick<Thing, "title">) =>
  isAction(thing.title) ? onVerb(thing.title, (verb) => verb) : null;

/** Said to Jo, or of Jo: "dinner at Jo's school" is dinner at your school, and at Jo's is at your place. */
export const ofTheirs = (text: string, name: string, own: "your" | "their") =>
  text.replace(
    new RegExp(
      `(?<![\\p{L}\\p{N}])${literal(name)}['’]s(?![\\p{L}\\p{N}])(?<what> (?!${AFTER_A_PLACE})\\p{L})?`,
      "giu",
    ),
    (_, what: string | undefined) => (what ? own + what : `${own} place`),
  );
const AFTER_A_PLACE =
  "(?:at|from|to|on|in|with|for|by|and|or|instead|another|today|tonight|any|now|is|are|has|have|will|can|can't|before|after|until|when|so|moves?|waits?|goes|happens)\\b";

/** "Dad picks up Leo", "Maya does the big pitch", "Jo takes Leo to swimming". */
export function doesThing(day: Day, thing: Thing): string {
  const who = whoIn(day, thing.doer),
    says = howTheyDoIt(day, thing);
  return who === "you" ? says : who + ofTheirs(says.slice(who.length), who, "their");
}
function howTheyDoIt(day: Day, thing: Thing): string {
  const who = whoIn(day, thing.doer),
    you = who === "you";
  // Your sister came along to pick up Leo. When she does it, she does not come along with herself.
  if (isAction(thing.title))
    return `${who} ${onVerb(without(thing.title, nameOf(day, thing.doer)), you ? (verb) => verb : thirdPerson)}`;
  const child = takenAlong(day, thing);
  if (child)
    return `${who} ${you ? "take" : "takes"} ${inside(child.name)} to ${nameThing({ title: childless(thing.title, child) })}`;
  const verb = actingVerb(day, thing);
  return `${who} ${you ? (verb === "be" ? "are" : verb) : { be: "is", do: "does", "go to": "goes to" }[verb]} ${verb === "be" ? "home for " : ""}${nameThing(thing)}`;
}
/** Nobody does the gas inspector. */
const AT_THE_DOOR =
  /\b(?:inspector|plumber|electrician|engineer|technician|locksmith|tow truck|(?:repair|gas|boiler|broadband|internet|tv|washing machine) ?(?:man|men|guy|woman))$/i;
/** A colleague does your pitch. Your mum goes to the parents evening, and is home for the plumber. */
export function actingVerb(day: Day, thing: Thing): "do" | "be" | "go to" {
  if (thing.place === "home") return thing.light || AT_THE_DOOR.test(thing.title) ? "be" : "do";
  return thing.place === "online" ||
    thing.place === "work" ||
    personOf(day, thing.doer)?.side === "work" ||
    /\b(?:run|shop|shopping|groceries|errands)(?: (?:on|before|after) .*)?$/i.test(thing.title)
    ? "do"
    : "go to";
}
/** The child you bring somewhere. Nobody takes Leo to his own bedtime story. */
export const takenAlong = (day: Day, thing: Thing) =>
  thing.where === HOME ? undefined : childIn(day, thing);
export const childIn = (day: Day, thing: Thing) =>
  thing.with.map((key) => personOf(day, key)).find((p) => p?.role === "child");

const spot = (where: string) =>
  where === HOME
    ? "at home"
    : `at ${/^[A-Z][a-z]+$/.test(where) && COMMON.has(where.toLowerCase()) ? `the ${where.toLowerCase()}` : where}`;

/** Jo is at school, and not at Jo's school. */
const spotFor = (where: string, person: Person | undefined) => {
  const own = person && where.toLowerCase().startsWith(`${person.name.toLowerCase()}'s `);
  if (!own) return spot(where);
  const what = where.slice(person.name.length + 3);
  return /^(?:school|nursery|work)$/i.test(what) ? `at ${what.toLowerCase()}` : `at their ${what}`;
};

/** Where a person is during a thing: "at the dentist", "in the stand-up". Somebody who is only taken along is at its place. */
export function atThing(day: Day, thing: Thing, who: string): string {
  const person = personOf(day, who);
  if (thing.doer !== who && isAction(thing.title)) return spotFor(thing.where, person);
  const name =
    person && person.role !== "you"
      ? ofTheirs(nameThing({ title: without(thing.title, person.name) }), person.name, "their")
      : nameThing(thing);
  if (isAction(thing.title)) return name;
  const travels = thing.place === "airport" || thing.place === "station";
  return `${thing.place === "online" ? "in" : travels ? "on" : "at"} ${name}`;
}

/** "Lunch with Dad" is just "Lunch" when you say it to Dad, and so is "Lunch with my brother Vik" to Vik. */
export const without = (title: string, name: string) =>
  title.replace(
    new RegExp(
      `\\s+(with|for)\\s+(?:(?:the|my|our|your)\\s+(?:\\p{L}+\\s+)?)?${literal(name.replace(/^(?:the|my|our|your)\s+/i, ""))}$`,
      "iu",
    ),
    "",
  );

/** "You woke up sick" becomes "I woke up sick", for a letter that you sign. */
export const toMe = (text: string) =>
  text
    .replace(/\b([Yy])ou are\b/g, "I am")
    .replace(/\b[Yy]ou['’]re\b/g, "I'm")
    .replace(/\bYour\b/g, "My")
    .replace(/\byour\b/g, "my")
    .replace(/\b[Yy]ourself\b/g, "myself")
    .replace(/(^|[.!?,]\s+|\b(?:and|so|that|because|when|if|but)\s+)[Yy]ou\b/g, "$1I")
    .replace(/\b[Yy]ou\b/g, "me");

/** "I woke up sick" becomes "You woke up sick", for a screen that talks to you. */
export const toYou = (text: string) =>
  text
    .replace(/\b[Ii] am\b/g, "you are")
    .replace(/\b[Ii]['’]?m\b/g, "you're")
    .replace(/\b[Ii] was\b/g, "you were")
    .replace(/\b[Ii](?=\b)(?!['’]?[a-z])/g, "you")
    .replace(/\bi(?=['’])/gi, "you")
    .replace(/\bmyself\b/gi, "yourself")
    .replace(/\bmy\b/gi, "your")
    .replace(/\bmine\b/gi, "yours")
    .replace(/\bme\b/gi, "you")
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
