import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { HOME } from "../types.ts";
import type { Firm, Person, PlaceKind, Thing } from "../types.ts";
import { isErrand, isLift, upper } from "../words.ts";
import { FETCH } from "./people.ts";
import type { People } from "./people.ts";

/** Words that only lead up to the thing: "so I've got a", "then I need to". */
const LEADING = new RegExp("^(?:so|and|but|then|nothing (?:until|till|before)|um+|uh+|er+|ok|okay|well|also|plus|just|maybe|first|next|later|finally|afterwards|after that|in between|again|today|tomorrow|tonight|early|quickly|" +
  "this (?:morning|afternoon|evening)|(?:in|during) the (?:morning|afternoon|evening)|in the|i'm|i am|i've|i'll|i|we're|we are|we've|we'll|we|you|he|she|they|there's|there is|there are|it's|it is|that's|" +
  "got|gotta|have|had|has|need|needs|want|wants|going|gonna|will|should|must|to|be|get|go|do|doing|me|a|an|the|at|in|on|of|some|my|our|see|see the|another|coming|is|are|with)(?![a-z'])[\\s,:.\\-]*", "i");
const TRAILING = /[\s,:.\-(]+(?:today|tomorrow|tonight|this (?:morning|afternoon|evening)|in the (?:morning|afternoon|evening)|near(?: there)?|there|coming|again|please|too|as well|or so|ish|sharp|at|on|in|from|for|by|around|about|between|and|then|with|is|starts?|i|before that|after that|before|after|until|till|the|a)$/i;
const HESITATION = /(?:^|\s)(?:um+|uh+|erm*|like,)(?=\s|$)/gi;
const RELATION = /\b(?:my|our) (?=(?:mum|mom|mummy|mommy|dad|daddy|grandma|granny|gran|nan|nana|grandpa|grandad)\b)/gi;

const BASE: Record<string, string> = { picks: "pick", picking: "pick", takes: "take", taking: "take", drops: "drop", dropping: "drop", collects: "collect", collecting: "collect", fetches: "fetch", fetching: "fetch", gets: "get", getting: "get", brings: "bring", bringing: "bring", walks: "walk", walking: "walk", "looks after": "look after", "looking after": "look after", babysits: "babysit", babysitting: "babysit" };
const SOMEBODY_DOES = new RegExp(`^(?<who>(?:my |our |the )?[a-zà-ÿ][a-zà-ÿ'-]*)(?:'s| is| will| can)? (?<verb>${Object.keys(BASE).join("|")}|pick|take|drop|collect|fetch|get|bring|walk|look after|babysit)(?<rest> .+)$`, "i");
/** "Mum is coming for dinner" is dinner with Mum, at home. */
const COMING = /^(?<who>(?:my |our )?[\p{L}'-]+)(?: is|'s| are|'re)? (?:coming|comes|visiting|joining)(?: over| round)?(?: for (?<what>.+))?$/iu;
const TO_PLACE = /^(?<who>.+?) to (?:the )?(?<place>school|nursery|daycare|kindergarten|preschool|swimming|football|ballet|dance|training|practice)\b/i;

/** What the words are about, without the time and the small talk. Null when nothing is left. */
export function titleOf(said: string, people: People): { title: string; doer: Person } | null {
  let rest = said.replace(HESITATION, " ").replace(/\bw\/\s*/gi, "with ").replace(/\s+/g, " ").trim();
  const strip = () => {
    for (let was = ""; was !== rest; ) {
      was = rest;
      rest = rest.replace(/^[\s,:.\-)*]+/, "").replace(LEADING, "").replace(TRAILING, "").replace(/[\s,:\-.(]+$/, "");
    }
  };
  const you = people.all.find((p) => p.role === "you")!;
  let doer = you;
  rest = rest.replace(/^[\s,:.\-]*(?:(?:and|then|so|but|plus|also)\s+)*/i, "");

  const coming = COMING.exec(rest.replace(TRAILING, ""));
  const guest = coming && people.find(coming.groups!.who!);
  if (guest && guest.role !== "you") rest = `${coming.groups!.what ?? "Visit"} with ${guest.name} at home`;
  const does = SOMEBODY_DOES.exec(rest);
  const who = does && people.find(does.groups!.who!);
  if (does && who && who.role !== "child") {
    doer = who;
    const verb = does.groups!.verb!.toLowerCase();
    rest = `${BASE[verb] ?? verb}${does.groups!.rest}`;
  } else {
    strip();
    const lift = TO_PLACE.exec(rest);
    if (lift && !new RegExp(`^(?:${FETCH}|going|go)\\b`, "i").test(rest) && people.find(lift.groups!.who!, { child: true })?.role === "child") rest = `take ${rest}`;
  }
  strip();
  rest = rest.replace(RELATION, "").replace(/\bmy\b/gi, "your");
  if (!/[a-z0-9]/i.test(rest)) return null;
  for (const p of people.all) {
    const name = p.name.replace(/^(?:The|Your) /, "");
    if (name !== p.name || p.role === "you") continue;
    rest = rest.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}(?![\\p{L}\\p{N}])`, "giu"), () => name);
  }
  return { title: upper(rest).slice(0, 60).trim(), doer };
}

const PLACE_WORDS: readonly [RegExp, PlaceKind][] = [
  [/\b(?:at|from|to|be) home\b|\bmy place\b|\bour place\b/, "home"],
  [/\b(?:school|nursery|daycare|day care|kindergarten|preschool|pre-school|creche|kita|uni|university|college|campus|library)\b/, "school"],
  [/\bairport\b/, "airport"], [/\bstation\b/, "station"], [/\bgarage\b/, "garage"], [/\bhotel\b/, "hotel"], [/\bchurch\b/, "worship"], [/\bpool\b/, "pool"], [/\bgym\b/, "gym"],
  [/\bpark\b/, "park"], [/\bhospital|surgery|clinic\b/, "clinic"], [/\bcaf[eé]\b/, "cafe"], [/\brestaurant\b/, "food"],
  [/\b(?:office|work|working|deep work|studio|warehouse|site)\b/, "work"],
];
const wordPlace = (said: string) => PLACE_WORDS.find(([word]) => word.test(said))?.[1] ?? null;
const WHERE: Record<PlaceKind, string> = {
  home: HOME, online: "Online", work: "Office", school: "School", clinic: "Clinic", food: "Restaurant", cafe: "Cafe", shop: "Shops", gym: "Gym", pool: "Pool", park: "Park", party: "Party",
  airport: "Airport", station: "Station", salon: "Salon", garage: "Garage", stage: "Stage", hotel: "Hotel", worship: "Church", other: "Somewhere else",
};
const FETCHING = /^(?:pick|collect|fetch|drop|get|bring)\b/i;

/** Where it happens. What the person said comes first, then what everybody knows about such a thing. */
export function placeOf(title: string, child: Person | undefined, last: Thing | undefined): { place: PlaceKind; where: string } {
  const low = title.toLowerCase();
  const named = /\b(?:at|in) (?:the )?((?:[A-ZÀ-Þ][\p{L}'&]*)(?: [A-ZÀ-Þ][\p{L}'&]*)*)/u.exec(title)?.[1]
    ?? upper(/\bat the ([a-z]+)$/.exec(title)?.[1] ?? "");
  const settled = (place: PlaceKind) => {
    const where = place === "home" || place === "online" ? WHERE[place]
      : named && !kindOf(named) ? named
      : place === "school" && child && !/^(?:The|Your) /.test(child.name) ? `${child.name}'s school`
      : place === "clinic" || place === "stage" ? upper(kindWord(low) ?? WHERE[place]) : WHERE[place];
    // "Take the dog to the kennel" happens at the kennel.
    const spot = isLift(title) ? / (?:to|at|from) (?:the )?(.+)$/i.exec(title)?.[1] : undefined;
    return { place, where: place === "other" && where === WHERE.other ? upper(spot ?? title) : where };
  };
  if (FETCHING.test(low)) {
    const spot = / (?:from|at|to) (.+)$/.exec(low)?.[1];
    if (spot) { const at = wordPlace(spot) ?? kindOf(spot)?.place; if (at) return settled(at); }
    if (/^(?:pick|collect|fetch|get) (?:it|the car|car)\b/.test(low) && last?.place === "garage") return { place: "garage", where: last.where };
    return settled(child ? "school" : "shop");
  }
  const kind = kindOf(title);
  if (/\b(?:at|from) home\b/.test(low) && kind?.place !== "online") return settled("home");
  return settled(kind?.place ?? wordPlace(low) ?? "other");
}
const kindWord = (title: string) => kindOf(title)?.words.filter((w) => title.includes(w)).sort((a, b) => b.length - a.length)[0];

const CARE: Firm[] = ["time", "place", "today"];
/** What can't change. Only you can do it, unless it is something anybody could do: an errand, a lift, a child to take along, a meeting for the team. */
export function firmOf(title: string, place: PlaceKind, others: readonly Person[]): Firm[] {
  const has = (role: Person["role"]) => others.some((p) => p.role === role);
  if (has("child") && FETCHING.test(title)) return CARE;
  if (has("adult") && isLift(title) && (place === "station" || place === "airport")) return CARE;
  const kind = kindOf(title), firm = kind?.firm ?? [];
  const isPhone = kind?.place === "online" && !kind.job;
  const forAnybody = isErrand(title) || (has("child") && !has("adult") && !(firm.includes("who") && firm.includes("time") && kind?.place !== "school")) ||
    (kind !== null && !firm.includes("who") && (!isPhone || has("desk")));
  return forAnybody ? firm.filter((f) => f !== "who") : [...new Set<Firm>([...firm, "who"])];
}

/** Who to write to when it can't happen. */
const DESKS: readonly [RegExp, string][] = [
  [/\bdentist\b/i, "The dentist"], [/\b(?:doctor|gp)\b/i, "The doctor"], [/\bphysio\b/i, "The physio"], [/\bvet\b/i, "The vet"], [/\btherap(?:y|ist)\b/i, "The therapist"],
  [/\bhair ?cut|hairdresser|barber|salon\b/i, "The hairdresser"], [/\bgarage|mechanic\b/i, "The garage"], [/\bplumber\b/i, "The plumber"], [/\belectrician\b/i, "The electrician"],
];
export const deskOf = (title: string) => DESKS.find(([word]) => word.test(title))?.[1] ?? null;
