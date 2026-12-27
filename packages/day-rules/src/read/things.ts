import { isForAnimal } from "../animals.ts";
import { errandIn, kindOf } from "../kinds.ts";
import { HOME } from "../types.ts";
import { firmly, nobodyMoves } from "../told/nobody-moves.ts";
import type { Firm, Person, PlaceKind, Thing } from "../types.ts";
import { isErrand, isLift, upper } from "../words.ts";

/** A deadline for the wedding album is no wedding. But meeting Sarah for coffee is coffee. */
export const kindSaid = (title: string) =>
  errandIn(title) ??
  (/^(?:meet|visit|catch)/i.test(title) ? null : kindOf(title.replace(/ (?:for|about) .*$/i, ""))) ??
  kindOf(title);

const PLACE_WORDS: readonly [RegExp, PlaceKind][] = [
  [/\b(?:at|from|to|be|arriving) home\b|\bhome$|\b(?:my|our|your) place\b|\bat (?:ours|mine)\b/, "home"],
  // Whoever comes to your door, and what you do when it is shut.
  [
    /\b(?:engineer|guy|(?:gas|boiler|delivery|internet|repair) man|van|movers|cleaner|carer|respite|guests?|'s visit$|takeaway|telly|tv|film night|desk|puja|sleep|rest|lie-?(?:down|in)|feed)\b/,
    "home",
  ],
  [/\b(?:post office|dry cleaners?|garden centre|shops?|market|bank)\b/, "shop"],
  [
    /\b(?:school|nursery|daycare|day care|kindergarten|preschool|pre-school|creche|kita|uni|university|college|campus|library)\b/,
    "school",
  ],
  [/\bairport\b/, "airport"],
  [/\bstation\b/, "station"],
  [/\bgarage\b/, "garage"],
  [/\b(?:hotel|check-?out)\b/, "hotel"],
  [/\bchurch\b/, "worship"],
  [/\bpool\b/, "pool"],
  [/\bgym\b/, "gym"],
  [/\bpark\b/, "park"],
  [/\bhospital|surgery|clinic\b/, "clinic"],
  [/\bcaf[eé]\b/, "cafe"],
  [/\brestaurant\b/, "food"],
  [/\b(?:office|work|working|focus|studio|warehouse|site)\b/, "work"],
];
const wordPlace = (said: string) => PLACE_WORDS.find(([word]) => word.test(said))?.[1] ?? null;
export const WHERE: Record<PlaceKind, string> = {
  home: HOME,
  online: "Online",
  work: "Office",
  school: "School",
  clinic: "Clinic",
  food: "Restaurant",
  cafe: "Cafe",
  shop: "Shops",
  gym: "Gym",
  pool: "Pool",
  park: "Park",
  party: "Party",
  airport: "Airport",
  station: "Station",
  salon: "Salon",
  garage: "Garage",
  stage: "Stage",
  hotel: "Hotel",
  worship: "Church",
  other: "Somewhere else",
};
const FETCHING = /^(?:pick|collect|fetch|drop|get|bring)\b/i;

/** Where it happens. What the person said comes first, then what everybody knows about such a thing. */
const ON_A_SCREEN =
  /^(?:online|virtual|remote|zoom) (?!shop|order|bank)|^zoom$|\b(?:on|over|via) (?:zoom|teams|skype)$/;
export function placeOf(
  title: string,
  child: Person | undefined,
  last: Thing | undefined,
): { place: PlaceKind; where: string } {
  const low = title.toLowerCase();
  const named =
    /\b(?:at|in) (?:the )?((?:[A-ZÀ-Þ][\p{L}'&]*)(?: [A-ZÀ-Þ][\p{L}'&]*)*)/u.exec(title)?.[1] ??
    upper(/\bat the ([a-z]+(?: [a-z]+)?)$/.exec(title)?.[1] ?? "");
  const settled = (place: PlaceKind) => {
    const where =
      place === "home" || place === "online"
        ? WHERE[place]
        : named && !kindOf(named)
          ? named
          : place === "school" && child && !/^(?:The|Your) /.test(child.name)
            ? `${child.name}'s school`
            : place === "worship"
              ? upper(/\b(?:temple|mosque|synagogue)\b/.exec(low)?.[0] ?? WHERE.worship)
              : place === "clinic" || place === "stage"
                ? upper(kindWord(low) ?? WHERE[place])
                : WHERE[place];
    // "Take the dog to the kennel" happens at the kennel.
    const visited = /^visit (?:your )?(\S+)$/i.exec(title)?.[1];
    if (visited && place === "other") return { place, where: `${upper(visited)}'s` };
    const spot = isLift(title) ? / (?:to|at|from) (?:the )?(.+)$/i.exec(title)?.[1] : undefined;
    return { place, where: place === "other" && where === WHERE.other ? upper(spot ?? title) : where };
  };
  // "Online class", "lesson on Zoom": it happens there already, and nobody has to say so again.
  if (ON_A_SCREEN.test(low)) return settled("online");
  if (FETCHING.test(low) && !/^(?:drop|pick).?(?:off|up)$/.test(low)) {
    const spot = / (?:from|at|to) (.+)$/.exec(low)?.[1];
    if (spot) {
      const at = wordPlace(spot) ?? kindOf(spot)?.place;
      if (at) return settled(at);
    }
    if (/^(?:pick|collect|fetch|get) (?:it|the car|car)\b/.test(low) && last?.place === "garage")
      return { place: "garage", where: last.where };
    return settled(child ? "school" : "shop");
  }
  if (/ home$/.test(low) && isLift(title)) return settled("home");
  if (/^leaving$/.test(low)) return last ? { place: last.place, where: last.where } : settled("home");
  // What children eat at home is not a table at a restaurant.
  if (
    /\b(?:kids?|children)(?:'s?)? (?:dinner|tea|supper|lunch|breakfast)\b|\b(?:dinner|tea|supper|lunch|breakfast) for the (?:kids|children)\b/.test(
      low,
    )
  )
    return settled("home");
  const kind = kindSaid(title);
  if (/\b(?:at|from) home\b|\bat (?:ours|mine)\b/.test(low) && kind?.place !== "online")
    return settled("home");
  return settled(kind?.place ?? wordPlace(low) ?? "other");
}
const kindWord = (title: string) =>
  kindOf(title)
    ?.words.filter((w) => title.includes(w))
    .sort((a, b) => b.length - a.length)[0];

const CARE: Firm[] = ["time", "place", "today"];
/**
 * What can't change. Nobody moves a surgery or a court hearing for you, so unless you say so all of it stays. Nobody moves
 * a flight either, and its own kind says so. But you do miss one when you wake up sick.
 */
export const firmOf = (title: string, place: PlaceKind, others: readonly Person[]): Firm[] => {
  // The hours are theirs, and any adult can open the door.
  if (place === "home" && /\b(?:inspector|meter reader)$/i.test(title)) return ["time", "today"];
  const usual = usualFirm(title, place, others),
    firm = nobodyMoves(title) && !/\b(?:flight|fly|flying)\b/i.test(title) ? firmly(usual, others) : usual;
  return isBrought(title, place, others) ? firm.filter((what) => what !== "who") : firm;
};

/** Dad has to get to his dialysis, and whoever drives him sits outside. */
const isBrought = (title: string, place: PlaceKind, others: readonly Person[]) =>
  place === "clinic" &&
  /^(?:take|bring|drive|get) .+ to /i.test(title) &&
  others.some(({ role }) => role === "adult");

/** Only you can do it, unless it is something anybody could do: an errand, a lift, a child to take along, a meeting for the team. */
function usualFirm(title: string, place: PlaceKind, others: readonly Person[]): Firm[] {
  const has = (role: Person["role"]) => others.some((p) => p.role === role);
  if (has("child") && FETCHING.test(title)) return CARE;
  if (has("adult") && isLift(title) && (place === "station" || place === "airport")) return CARE;
  const kind = kindOf(title),
    firm = kind?.firm ?? [];
  const isPhone = kind?.place === "online" && !kind.job;
  const forAnybody =
    isErrand(title) ||
    isForAnimal(title) ||
    (has("child") &&
      !has("adult") &&
      !(firm.includes("who") && firm.includes("time") && kind?.place !== "school")) ||
    (kind !== null && !firm.includes("who") && (!isPhone || has("desk")));
  return forAnybody ? firm.filter((f) => f !== "who") : [...new Set<Firm>([...firm, "who"])];
}

/** Who to write to when it can't happen. */
const DESKS: readonly [RegExp, string][] = [
  [/\bdentist\b/i, "The dentist"],
  [/\b(?:doctor|gp)\b/i, "The doctor"],
  [/\bphysio\b/i, "The physio"],
  [/\bvet\b/i, "The vet"],
  [/\btherap(?:y|ist)\b/i, "The therapist"],
  [/\bhair ?cut|hairdresser|barber|salon\b/i, "The hairdresser"],
  [/\bgarage|mechanic\b/i, "The garage"],
  [/\bplumber\b/i, "The plumber"],
  [/\belectrician\b/i, "The electrician"],
  [
    /\b(?:oven|boiler|gas|heating|fridge|repairs?|cable|internet|broadband|alarm)[ -]?(?:man|guy|engineer|technician|person)\b/i,
    "The engineer",
  ],
];
/** "Barber work" is what the barber does all day. Nobody else has to say yes to it. */
export const deskOf = (title: string) =>
  / work$/i.test(title) ? null : (DESKS.find(([word]) => word.test(title))?.[1] ?? null);
