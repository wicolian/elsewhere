// What an event of a calendar means for a day, and what a changed day means for the calendar. Only rules: nothing here asks
// anybody or writes anything. The words of an event are other people's words. They are shown, and never followed.
import { clock, HOME, list } from "day-rules";
import type { Day, Person, PlaceKind, Thing } from "day-rules";
import { deskOf, firmOf, isLift, kindOf, People, placeOf } from "day-rules/titles";
import type { Doc } from "../_generated/dataModel";
import { free } from "../words/check";
import { PEOPLE, THINGS, TITLE_CHARS } from "../sizes";
import type { LocalDay } from "./zones";

type When = { dateTime?: string; date?: string; timeZone?: string };
type Guest = {
  email?: string;
  displayName?: string;
  self?: boolean;
  responseStatus?: string;
  resource?: boolean;
};
/** An event as Google writes it, as far as we ask for it. */
export type Event = {
  id: string;
  etag: string;
  status?: string;
  summary?: string;
  location?: string;
  start?: When;
  end?: When;
  transparency?: string;
  eventType?: string;
  organizer?: { self?: boolean };
  attendees?: Guest[];
  attendeesOmitted?: boolean;
  locked?: boolean;
  privateCopy?: boolean;
  hangoutLink?: string;
};
export const isEvent = (one: unknown): one is Event =>
  typeof one === "object" &&
  one !== null &&
  typeof (one as Event).id === "string" &&
  typeof (one as Event).etag === "string";

export type Slot = Doc<"events">["now"];
type Row = Omit<Doc<"events">, "_id" | "_creationTime" | "day">;
export type Contact = Pick<Doc<"contacts">, "name" | "role" | "email">;
export type Offer = { name: string; email: string };

export const SHORTEST = 5;
const INKS = 7,
  LATEST = 36 * 60,
  WHERE_CHARS = 40;
const ADDRESS = /([^\s@<>()"',;:]+)@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g;
/** Somebody's words on one line, with nobody's address in them. */
const clean = (text: string, most: number) =>
  text.replace(ADDRESS, "$1").replace(/\s+/g, " ").trim().slice(0, most).trim();
export const titleOf = (event: Event) =>
  clean(event.summary ?? "", TITLE_CHARS) || "Something in your calendar";

export const slotOf = (event: Event): Slot => ({
  start: { dateTime: event.start?.dateTime ?? "", timeZone: event.start?.timeZone ?? null },
  end: { dateTime: event.end?.dateTime ?? "", timeZone: event.end?.timeZone ?? null },
  title: event.summary ?? "",
  free: event.transparency === "transparent",
});
export const whoseIs = (event: Event): Row["whose"] =>
  !event.organizer?.self || event.locked || event.privateCopy || event.eventType === "fromGmail"
    ? "theirs"
    : event.attendeesOmitted || event.attendees?.some(({ self, resource }) => !self && !resource)
      ? "shared"
      : "yours";

/** Why this event is not something you do that day, or null when it is. */
export function whyNot(event: Event): string | null {
  const title = titleOf(event);
  if (event.eventType === "workingLocation") return `"${title}" only says where you work.`;
  if (event.eventType === "outOfOffice") return `"${title}" only says that you are away.`;
  if (event.status === "cancelled") return `"${title}" is cancelled.`;
  if (!event.start?.dateTime || !event.end?.dateTime) return `"${title}" lasts all day.`;
  if (event.attendees?.some(({ self, responseStatus }) => self && responseStatus === "declined"))
    return `You said no to "${title}".`;
  if (event.transparency === "transparent") return `"${title}" does not take your time.`;
  return null;
}

const GENERAL: readonly PlaceKind[] = ["work", "online", "other"];
function spotOf(event: Event, title: string, child: Person | undefined): Pick<Thing, "place" | "where"> {
  const known = kindOf(title) || child ? placeOf(title, child, undefined) : null;
  const said = clean((event.location ?? "").split(",")[0]!, WHERE_CHARS);
  if (/^(?:at |my )?home$/i.test(said)) return { place: "home", where: HOME };
  if (event.attendees?.some(({ resource }) => resource) || /\b(?:room|floor|office|hq)\b/i.test(said))
    return { place: "work", where: "Office" };
  if (said && !/https?:|\bzoom\b|\bmeet\.google\b|\bteams\b|^online$/i.test(said)) {
    // "Blue Bottle Cafe" says more than "meeting" does. "12 Park Lane" is not a park.
    const there = /^\d/.test(said) ? "other" : placeOf(said, undefined, undefined).place;
    const own =
      known && !GENERAL.includes(known.place)
        ? known.place
        : there !== "other"
          ? there
          : (known?.place ?? "other");
    return { place: own === "home" || own === "online" ? "other" : own, where: said };
  }
  // Google puts a link into nearly everything with a guest, so it says little about a dentist. Nobody drives to "Flight school
  // demo" with a link in it.
  const isLinked = !!said || !!event.hangoutLink;
  const isCall = isLinked && [...GENERAL, "school"].includes(known?.place ?? "other");
  return !known || (isCall && !child) || (isLinked && GENERAL.includes(known.place))
    ? { place: "online", where: "Online" }
    : known;
}

/** Where an event is for somebody who has it as this thing. */
export const whereIs = (event: Event, people: readonly Person[], thing: Thing | undefined) =>
  spotOf(
    event,
    titleOf(event),
    people.find(({ key, role }) => role === "child" && thing?.with.includes(key)),
  );

const PRIVATE =
  /@(?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|proton|protonmail|gmx|web)\.[a-z.]+$/i;
const TITLED = /^(?:the|dr|mr|mrs|ms|prof|sir|team)\.?$/i;
/** "jo.smith@example.com" is Jo Smith. */
const nameIn = (address: string) =>
  address
    .split("@")[0]!
    .replace(/\+.*$/, "")
    .split(/[._\-\d]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ") || "Somebody";

/** Everybody in the events of a day, each once. */
class Guests {
  readonly people: Person[];
  readonly offers: Offer[] = [];
  readonly #reader: People;
  readonly #contacts: readonly Contact[];
  readonly #known = new Map<string, Person>();

  constructor(day: Day, contacts: readonly Contact[], titles: string) {
    this.#reader = new People(day, titles);
    this.people = this.#reader.all;
    this.#contacts = contacts;
  }

  /** Whoever the title names: "Pick up Leo", "Dinner with Dad". */
  named(title: string, isWork: boolean): Person[] {
    if (this.people.length + 4 > PEOPLE) return [];
    // Whoever has to be brought somewhere is a child, unless they arrive at a station.
    const isRide = isLift(title) && !/\b(?:station|airport)\b/i.test(title);
    return this.#reader
      .in(title, isWork ? "work" : "home")
      .map((one) => (isRide ? (this.#reader.find(one.name, { child: true }) ?? one) : one));
  }

  /** The person behind an invitation, or null when the day is full. */
  find({ email = "", displayName = "" }: Guest, isWork: boolean): Person | null {
    const address = email.trim().toLowerCase(),
      known = this.#known.get(address || displayName);
    if (known) return known;
    const contact = address ? this.#contacts.find((one) => one.email?.toLowerCase() === address) : undefined;
    const name = contact?.name ?? this.#call(clean(displayName, WHERE_CHARS) || nameIn(address));
    const side = (address && !PRIVATE.test(address)) || isWork ? "work" : "home";
    const person = this.#named(name, contact?.role === "you" ? "adult" : (contact?.role ?? "adult"), side);
    if (!person) return null;
    this.#known.set(address || displayName, person);
    if (address && !contact) this.offers.push({ name, email: address });
    return person;
  }
  desk(name: string): Person | null {
    return this.#named(name, "desk", "home");
  }

  #named(name: string, role: Person["role"], side: Person["side"]): Person | null {
    const same = this.people.find((one) => one.name.toLowerCase() === name.toLowerCase());
    if (same) return same;
    if (this.people.length >= PEOPLE) return null;
    const person: Person = {
      key: free(name, this.people),
      name,
      role,
      side,
      ink: ((this.people.length - 1) % INKS) + 1,
    };
    this.people.push(person);
    return person;
  }
  /** The first name is enough, unless somebody else goes by it. */
  #call(name: string): string {
    const words = name.split(" "),
      first = words[0]!;
    if (words.length < 2 || words.length > 3 || TITLED.test(first) || !/^\p{Lu}\p{Ll}+$/u.test(first))
      return name;
    const isTaken = [...this.#known.values(), ...this.#contacts].some(
      (one) => one.name.toLowerCase() === first.toLowerCase(),
    );
    return isTaken ? name : first;
  }
}

export type Brought = {
  day: Day;
  rows: Row[];
  left: string[];
  offers: Offer[];
  /** Said in `left` too. */
  noRoom: string | null;
};

/** The events of one day become things in it. What is in it already stays as it is. */
export function bringIn(
  before: Day,
  events: readonly Event[],
  local: LocalDay,
  contacts: readonly Contact[],
  known: ReadonlySet<string>,
  /** The things that have an event already. */
  linked: ReadonlySet<string>,
): Brought {
  const guests = new Guests(before, contacts, events.map(titleOf).join(", "));
  const things = [...before.things],
    blocks = [...before.blocks],
    rows: Row[] = [],
    left: string[] = [];
  let over = 0;
  for (const event of events) {
    if (known.has(event.id)) continue;
    const title = titleOf(event),
      why = whyNot(event);
    if (why) {
      left.push(why);
      continue;
    }
    const start = local.minute(Date.parse(event.start!.dateTime!)),
      end = Math.max(local.minute(Date.parse(event.end!.dateTime!)), start + SHORTEST);
    if (end > LATEST || end - start >= 24 * 60) {
      left.push(`"${title}" goes on for more than a day.`);
      continue;
    }
    if (start < 0) {
      if (end <= 0) continue;
      // It is part of yesterday, but you are not free before it is over.
      blocks.push({
        key: free(`before ${title}`, blocks),
        who: "you",
        from: 0,
        until: end,
        where: null,
        why: `${title} goes on until ${clock(end)}.`,
      });
      left.push(`"${title}" began the day before. You are busy until ${clock(end)}.`);
      continue;
    }
    if (start >= 24 * 60) continue;
    const link = (thing: Thing) =>
      rows.push({
        thing: thing.key,
        event: event.id,
        etag: event.etag,
        zone: local.zone,
        whose: whoseIs(event),
        from: start,
        until: end,
        where: thing.where,
        was: slotOf(event),
        now: slotOf(event),
        want: null,
        note: null,
      });
    // Somebody typed it before they connected their calendar. It is the same thing, not a second one.
    const typed = things.findIndex(
      (one) =>
        one.state === "on" &&
        one.start === start &&
        isSameName(one.title, title) &&
        !linked.has(one.key) &&
        !rows.some(({ thing }) => thing === one.key),
    );
    if (typed >= 0) {
      if (things[typed]!.end !== end) things[typed] = { ...things[typed]!, end };
      link(things[typed]!);
      continue;
    }
    if (things.length >= THINGS) {
      over++;
      continue;
    }

    const kind = kindOf(title),
      whose = whoseIs(event),
      isWork = kind?.job === true;
    const invited = (event.attendees ?? [])
      .filter(({ self, resource, responseStatus }) => !self && !resource && responseStatus !== "declined")
      .flatMap((guest) => guests.find(guest, isWork) ?? []);
    // Few people invite their own child, so then the title says who it is about.
    const others = invited.length || event.attendeesOmitted ? invited : guests.named(title, isWork);
    const spot = spotOf(
      event,
      title,
      others.find(({ role }) => role === "child"),
    );
    // Nobody is invited to your haircut either, but there is somebody to write to.
    const desk = others.length || event.attendeesOmitted ? null : deskOf(title);
    const withYou = [...new Set(desk ? [guests.desk(desk)].flatMap((one) => one ?? []) : others)];
    const firm = firmOf(title, spot.place, withYou);
    const thing: Thing = {
      key: free(title, things),
      title,
      ...spot,
      start,
      end,
      doer: "you",
      with: withYou.map(({ key }) => key),
      weight: kind?.weight ?? (isLift(title) && withYou.length ? 2 : 1),
      firm: event.attendeesOmitted && whose === "theirs" && !firm.includes("time") ? [...firm, "time"] : firm,
      light: kind?.light ?? false,
      state: "on",
      stuck: null,
    };
    things.push(thing);
    link(thing);
  }
  const noRoom = over
    ? `There was no room for ${over === 1 ? "one more" : `${over} more`}. A day holds ${THINGS} things at most.`
    : null;
  if (noRoom) left.push(noRoom);
  return {
    day: { ...before, people: guests.people, things, blocks },
    ...{ rows, left, noRoom, offers: guests.offers },
  };
}

const isSameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const at = ({ dateTime }: Slot["start"]) => Date.parse(dateTime);
export const isSame = (a: Slot, b: Slot) =>
  at(a.start) === at(b.start) &&
  at(a.end) === at(b.end) &&
  a.title.trim() === b.title.trim() &&
  a.free === b.free;

/** What the calendar should say about a thing now. An event keeps its hour when somebody else goes, or when nobody does. */
export function wanted(
  row: Pick<Row, "was" | "from" | "until">,
  thing: Thing | undefined,
  people: readonly Person[],
  local: LocalDay,
): Slot {
  const { was, from, until } = row,
    marked = (mark: string) => `${was.title.trim()} (${mark})`.trim();
  if (!thing || thing.state !== "on") return { ...was, title: marked("not today"), free: true };
  const isMoved = thing.start !== from,
    isAsLong = thing.end - thing.start === until - from;
  const start = isMoved ? local.at(thing.start) : at(was.start);
  const end = isAsLong ? start + at(was.end) - at(was.start) : local.at(thing.end);
  const doer = people.find(({ key }) => key === thing.doer);
  return {
    start: isMoved ? { ...was.start, dateTime: new Date(start).toISOString() } : was.start,
    end: isMoved || !isAsLong ? { ...was.end, dateTime: new Date(end).toISOString() } : was.end,
    title: doer && doer.role !== "you" ? marked(`${doer.name} does it`) : was.title,
    free: was.free,
  };
}

/** "Big pitch moves from 11:30 am to 3 pm." `was` and `now` are two versions of the event that was called `original`. */
export function tellSlot(title: string, original: string, was: Slot, now: Slot, local: LocalDay): string {
  const says = (when: Slot["start"]) => clock(local.minute(at(when)));
  const isAsLong = at(now.end) - at(now.start) === at(was.end) - at(was.start);
  const parts: string[] = [];
  if (at(now.start) !== at(was.start))
    parts.push(
      `moves from ${says(was.start)} to ${says(now.start)}${isAsLong ? "" : ` and ends at ${says(now.end)}`}`,
    );
  else if (!isAsLong) parts.push(`ends at ${says(now.end)} instead of ${says(was.end)}`);
  const mark = now.title
    .trim()
    .slice(original.trim().length)
    .replace(/^ ?\(|\)$/g, "");
  if (now.title.trim() !== was.title.trim()) parts.push(mark ? `gets the mark "${mark}"` : "loses its mark");
  if (now.free !== was.free) parts.push(now.free ? "shows as free" : "takes your time again");
  return `${title} ${list(parts)}.`;
}

/** What the owner has to do, because we do not touch what other people see. */
export function tellByHand(
  { whose, now }: Pick<Row, "whose" | "now">,
  title: string,
  thing: Thing | undefined,
  people: readonly Person[],
  want: Slot,
  local: LocalDay,
): string {
  const isOurs = whose !== "theirs",
    isMoved = at(want.start) !== at(now.start);
  const whom = isOurs ? `Other people are in ${title}.` : `${title} is somebody else's event.`;
  const time = clock(local.minute(at(want.start)));
  const doer = people.find(({ key }) => key === thing?.doer);
  if (!thing || thing.state !== "on")
    return `${whom} ${isOurs ? "Cancel it in your calendar yourself, so that they hear of it." : "Say no to it in your calendar."}`;
  const todo = [
    isMoved
      ? isOurs
        ? `Move it to ${time} in your calendar yourself, so that they hear of it.`
        : `Ask them to move it to ${time}.`
      : "",
    !isMoved && at(want.end) !== at(now.end)
      ? `Tell them that it ends at ${clock(local.minute(at(want.end)))} for you.`
      : "",
    doer && doer.role !== "you" ? `Tell them that ${doer.name} comes instead of you.` : "",
  ];
  return [whom, ...todo.filter(Boolean)].join(" ");
}
