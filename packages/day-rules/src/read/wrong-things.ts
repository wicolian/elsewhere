// Bad news about things: another hour, longer, not ready, called off. And about the ways between them.
import { isDoneBy } from "../due.ts";
import { isRide } from "../journey.ts";
import { isAhead } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Minute, Thing } from "../types.ts";
import { agree, clock, nameThing, upper } from "../words.ts";
import { fetchedAt, fetching, isLeft } from "./collect.ts";
import { BRINGS, MIDNIGHT, NOON, RIDE_MINUTES } from "./clause.ts";
import type { Clause } from "./clause.ts";
import {
  ANOTHER_DAY,
  hasNoWheels,
  IN_REPAIR,
  MISSED,
  NEEDS_A_LIFT,
  SCHOOL,
  SEES_US,
  SOONER_LATER,
  STOPPED,
  WANTS_ME,
} from "./sounds.ts";
import type { Clock } from "./times.ts";
import { whichRides } from "./which-ride.ts";
import { isAway } from "./wrong-places.ts";
import { careFor, late, newThing } from "./wrong-people.ts";

/** What goes for everybody, or for nobody. */
const SERVICES: readonly { said: RegExp; title: RegExp; place: Thing["place"] | null }[] = [
  { said: /\b(?:trains?|rail\w*)\b/, title: /\b(?:trains?|rail)\b/i, place: "station" },
  { said: /\b(?:bus|buses|coach|coaches)\b/, title: /\b(?:bus|coach)\b/i, place: null },
  {
    said: /\b(?:tubes?|metro|underground|subway)\b/,
    title: /\b(?:tube|metro|underground|subway)\b/i,
    place: null,
  },
  { said: /\btrams?\b/, title: /\btram\b/i, place: null },
  { said: /\b(?:ferry|ferries|boats?)\b/, title: /\b(?:ferry|boat)\b/i, place: null },
  { said: /\b(?:flights?|planes?|air|airports?)\b/, title: /\b(?:flight|plane|fly)\b/i, place: "airport" },
];
const VISITOR = /\b(?:engineer|plumber|electrician|man|guy|delivery|repair|handyman|builder|van)\b/i;
/** "I'm on 2 to 10 instead" */
const ON_DUTY = /\bi(?:'m| am| start| work|'m working| have to start) (?:now )?(?:on|in|at|\d)/;
const TWO_HOURS = 2 * 60;
const IS_SENTENCE = /(?:'s|'re|\b(?:is|are|will|got|has|have|starts?|begins?|moved|changed))\b/;

/** "An hour earlier", "delayed by 40 minutes". Without a thing it is you who runs late. */
const LATE_FOR = /\blate (?:for|to|at)\b/;
export function shift(c: Clause): boolean {
  const minutes = c.length(),
    isYou =
      /^\s*(?:(?:and|but|so|now|because) )*(?:i|i'm|i'll|i've|we|we'll|running|gonna|going to be)\b/.test(
        c.low,
      ),
    thing = c.about ?? c.thing(undefined, { people: !isYou });
  if (!minutes || !thing) return false;
  const by = /earl|soon|forward/.test(SOONER_LATER.exec(c.low)!.groups!.way!) ? -minutes : minutes;
  // The food bank does not open later because you are late for it.
  if (by > 0 && isYou && isAway(thing) && LATE_FOR.test(c.low))
    return c.block(c.people.you, Math.max(c.day.minute, 0), thing.start + by, null, thing.where);
  c.reschedule(thing, thing.start + by, thing.end + by);
  // Until the carer is there, it is you who can't leave.
  if (by > 0 && thing.doer !== "you" && thing.where === HOME && isAhead(c.day, thing))
    c.block(c.people.you, thing.start, thing.start + by, HOME);
  return true;
}

export function hasNewTime(c: Clause, thing: Thing): boolean {
  newTime(c);
  // "Actually gym at 7" is no sentence to put into a letter.
  if (!IS_SENTENCE.test(c.low))
    c.why = `${upper(nameThing(thing))} ${agree(thing, "is")} at ${clock(c.shock.move.at(-1)!.start)} now.`;
  return true;
}

/** "My 3 o'clock is at 5 now", "the 9:30 call won't finish until 11". Whatever hour they name besides its own is a new one. */
export function atAnotherHour(c: Clause): boolean {
  if (ENDS_THEN.test(c.low)) return runsOver(c);
  return (!c.sounds(STOPPED) || NEXT.test(c.low)) && newTime(c);
}
const ENDS_THEN = /\b(?:finish\w*|ends?|over|overr[ua]n\w*|lasts?|longer|done|goes on|going on)\b/,
  NEXT = /\b(?:next|instead|now|another|later|earlier|taking|getting|catching)\b/,
  /** "At 4 instead of 11:15": the last hour is the old one. */
  INSTEAD_OF = /\b(?:instead of|rather than)(?: at)? *$/;

/** "The call moved from 9:30 to 11" */
const FROM_THEN =
  /\b(?:moved?|pushed?|shift(?:ed)?|chang(?:ed?|ing)|switch(?:ed)?|brought|bumped|put|postponed|rescheduled|delayed|goes|went|gone)\b[^\d]*\bfrom \d[\d:.]*(?: ?[ap]m)? (?:to|until|till)\b/;

/** "The others want to start at 1": it is what they do together, when there is one such thing. */
const EVERYBODY =
    /^\s*(?:(?:and|but|so) )?(?:the others|the rest|they|everyone|everybody|the (?:group|team|class))\b/,
  WITH_OTHERS = /\b(?:group|team|class|club|meeting|band|rehearsal|training|practice|game|match|workshop)\b/i;
const onlyOne = (all: readonly Thing[]) => (all.length === 1 ? all[0] : undefined);

export function newTime(c: Clause): boolean {
  const last = c.times.findLast(({ from }) => !INSTEAD_OF.test(c.low.slice(0, from))) ?? c.times.at(-1)!;
  // "Moved from 9:30 to 11" is no call of an hour and a half.
  const to = last.end && FROM_THEN.test(c.low) ? { ...last, start: last.end, end: null } : last;
  const isSchool = SCHOOL.test(c.low) && /\b(?:finish|clos|let|end)/.test(c.low);
  const thing =
    c.about ??
    (isSchool
      ? c.day.things.find(
          (t) =>
            t.place === "school" &&
            !BRINGS.test(t.title) &&
            t.with.some((p) => c.people.all.some((x) => x.key === p && x.role === "child")),
        )
      : c.thing(c.called ?? (c.times.length > 1 ? c.times[0]!.start.minute : null), {
          people: true,
        })) ??
    (ON_DUTY.test(c.low) ? c.jobs()[0] : undefined) ??
    (EVERYBODY.test(c.low)
      ? onlyOne(
          c.day.things.filter((t) => t.state === "on" && isAhead(c.day, t) && WITH_OTHERS.test(t.title)),
        )
      : undefined);
  if (!thing) return false;
  const start = c.nearest(to, thing);
  // "The report is due at 2 now" is by when, and not when you begin with it.
  if (isDoneBy(thing) && !to.end) return c.reschedule(thing, start - (thing.end - thing.start), start);
  const long = thing.end - thing.start,
    isWindow = thing.where === HOME && thing.with.length < 2 && long > TWO_HOURS && VISITOR.test(thing.title);
  // "Between 8 and 12" was when he could come. He does not stay for four hours.
  const end = to.end ? firstAfter(start, to.end) : start + (isWindow ? TWO_HOURS : long);
  return c.reschedule(thing, start, end);
}

/** "They need me at 2 instead of 5" names nothing but the old hour, and one thing begins then. */
export function notThen(c: Clause): boolean {
  const [to, old] = c.times.slice(-2),
    half = 12 * 60;
  if (!to || !old) return false;
  const thing = onlyOne(
    c.day.things.filter(
      (t) =>
        t.state === "on" && isAhead(c.day, t) && t.start % half === old.start.minute % half && !isDoneBy(t),
    ),
  );
  if (!thing) return false;
  const start = c.nearest(to, thing);
  return c.reschedule(thing, start, start + thing.end - thing.start);
}

export function runsOver(c: Clause): boolean {
  // "The meeting is running over until 12:30" is not about the lunch at 12:30.
  const thing = c.thing(null, { onlyByName: true }) ?? c.thing()!,
    until = c.times.at(-1);
  const end = c.length() ? thing.end + c.length()! : until ? c.settled(until, thing.end) : thing.end + 30;
  return c.reschedule(thing, thing.start, end);
}

/** "The call is going to be two hours" */
export function lasts(c: Clause): boolean {
  const thing = c.thing(null),
    minutes = c.length();
  if (!thing || !minutes) return false;
  // It takes longer, and has to be done by the same hour.
  return isDoneBy(thing)
    ? c.reschedule(thing, thing.end - minutes, thing.end)
    : c.reschedule(thing, thing.start, thing.start + minutes);
}

/** Still in the waiting room. */
export function notStarted(c: Clause): boolean {
  const thing = c.about ?? c.thing(null),
    minutes = c.length() ?? 30;
  if (!thing) return false;
  if (!c.length())
    c.guess(`You did not say how late ${nameThing(thing)} ${agree(thing, "is")}. I took half an hour.`);
  const start = Math.max(thing.start, c.now) + minutes;
  return c.reschedule(thing, start, start + thing.end - thing.start);
}

/** "The keys won't be ready until 3" is a new time for the keys. "Not until tomorrow" is none at all. */
export function notReady(c: Clause): boolean {
  const thing =
    c.thing(null) ??
    (IN_REPAIR.test(c.low)
      ? c.day.things.find(
          (t) =>
            t.state === "on" &&
            isAhead(c.day, t) &&
            /^(?:pick up|collect|get|fetch) .*\b(?:car|van|bike)\b/i.test(t.title),
        )
      : undefined);
  if (IN_REPAIR.test(c.low)) {
    // Nobody brings anything else there.
    c.why = c.why.replace(/^It(?:'s| is)\b/, "Your car is");
    slower(c);
  }
  const left = thing && isLeft(thing.title) ? thing : undefined,
    back = fetching(c.day, c.low, left);
  // It is there already, or will be. What can't happen is getting it back.
  if (left || (back && !c.about)) {
    if (ANOTHER_DAY.test(c.low)) return back ? c.stuck(back) : IN_REPAIR.test(c.low);
    if (c.times.length) return getsItBack(c, left, back);
  }
  if (thing && ANOTHER_DAY.test(c.low)) return c.stuck(thing);
  if (thing && c.times.length) return newTime(c);
  return IN_REPAIR.test(c.low);
}

/** "The car won't be ready until 6": the errand they had for it is at six now, and without one there is one. */
function getsItBack(c: Clause, left: Thing | undefined, back: Thing | undefined): boolean {
  const time = c.times.at(-1)!;
  if (back) {
    const start = c.nearest(time, back);
    return c.reschedule(back, start, start + back.end - back.start);
  }
  const ready = c.settled(time, left?.end ?? c.now),
    errand = fetchedAt(c.day, c.shock, c.low, left && ready < left.end ? ready + NOON : ready, left);
  if (!errand) return false;
  c.shock.add.push({ ...errand, key: keyFor(c, errand.key) });
  if (errand.start !== ready)
    c.guess(`You are busy when it is ready, so I put ${nameThing(errand)} at ${clock(errand.start)}.`);
  return true;
}
const keyFor = ({ day, shock }: Clause, key: string) => {
  const taken = [...day.things, ...shock.add].map((one) => one.key);
  return taken.includes(key) ? `${key}-back` : key;
};

/** "My prescription is ready after 5", and it is on nobody's list yet. */
export function readyAt(c: Clause): boolean {
  return getsItBack(c, undefined, fetching(c.day, c.low));
}

/** "The groomer says he's ready at 11": whoever is there is fetched then. When it could be two, only they know. */
export function readyThen(c: Clause): boolean {
  const back = c.day.things.filter(
      (t) => t.state === "on" && isAhead(c.day, t) && /^(?:pick up|collect|fetch|get)\b/i.test(t.title),
    ),
    said = new Set(c.low.match(/\p{L}{3,}/gu)),
    named = back.filter((t) =>
      `${t.title} ${t.where}`
        .toLowerCase()
        .match(/\p{L}{3,}/gu)!
        .some((word) => word !== "pick" && said.has(word)),
    );
  const [thing, ...more] = named.length ? named : back;
  if (!thing || more.length) return false;
  const start = c.nearest(c.times.at(-1)!, thing);
  return c.reschedule(thing, start, start + thing.end - thing.start);
}

/** Nobody leaves before the plumber has been, and he comes when he comes. */
export function waitsFor(c: Clause): boolean {
  const thing = c.thing(null);
  if (!thing) return false;
  if (c.times.length) newTime(c);
  return c.block(
    c.people.you,
    c.now,
    c.shock.move.find((m) => m.thing === thing.key)?.end ?? thing.end,
    HOME,
  );
}

/** A call at a quarter past three that nobody had planned. */
export function wantsMe(c: Clause): boolean {
  const { what } = WANTS_ME.exec(c.low)!.groups!,
    who = c.named(),
    time = c.times.at(-1);
  if (!time) return false;
  const start = c.settled(time, c.now),
    isCall = what!.includes("call"),
    withThem = who && who.role !== "you" ? who : null;
  const title = `${upper(what!)}${withThem ? ` with ${c.nameIn(withThem).replace(/^Your /, "your ")}` : ""}`;
  c.shock.add.push(
    newThing({
      key: keyFor(c, `wanted-${what!.replace(/\W+/g, "-")}`),
      title,
      place: isCall ? "online" : "work",
      where: isCall ? "Online" : (c.day.things.find((t) => t.place === "work")?.where ?? "Office"),
      start,
      end: time.end ? firstAfter(start, time.end) : start + (isCall ? 30 : 60),
      with: withThem ? [withThem.key] : [],
      weight: 2,
      firm: ["time", "who"],
    }),
  );
  return true;
}

/** "The vet can see us at 11:30": the appointment they had, or a new one. */
export function seesUs(c: Clause): boolean {
  const who = SEES_US.exec(c.low)!.groups!.who!,
    time = c.times.at(-1)!;
  if (c.about ?? c.thing(null, { onlyByName: true })) return newTime(c);
  const start = c.settled(time, c.now),
    isTheirs = /\b(?:cat|dog|puppy|kitten|rabbit)\b/.test(c.low) || who === "vet";
  const name = isTheirs ? "Vet" : upper(who),
    child = c.people.all.find((p) => p.role === "child" && c.says(p));
  c.shock.add.push(
    newThing({
      key: keyFor(c, who),
      title: name,
      place: "clinic",
      where: name,
      start,
      end: start + 40,
      with: [c.people.desk(`The ${who}`, "home").key, ...(child ? [child.key] : [])],
      weight: 3,
      firm: ["time", "place", "today"],
    }),
  );
  return true;
}

/** "Mum fell and needs me at 4": you are with her then, for an hour as far as anybody knows. */
export function needsMe(c: Clause): boolean {
  const who = c.named(),
    [time] = c.times;
  if (!who || who.role !== "adult" || who.side === "work" || !time) return false;
  const start = c.settled(time, c.now),
    name = c.nameIn(who).replace(/^Your /, "your ");
  if (c.day.things.some((t) => t.with.includes(who.key) && t.start === start)) return false;
  c.guess(`You did not say for how long ${name} needs you. I took one hour.`);
  c.shock.add.push(
    newThing({
      key: keyFor(c, `be-with-${who.key}`),
      title: `Be with ${name}`,
      ...(/\b(?:hospital|a&e|clinic)\b/.test(c.low)
        ? { place: "clinic" as const, where: "Hospital" }
        : { place: "other" as const, where: `${upper(name)}'s` }),
      start,
      end: start + 60,
      with: [who.key],
      weight: 3,
      firm: ["time", "today"],
    }),
  );
  return true;
}

/** "Fully booked, only a table at 9" is about dinner, whatever else there is at nine. */
export function onlyLeft(c: Clause): boolean {
  const to = c.times.at(-1)!,
    isFood = /\b(?:table|restaurant|bistro)\b/.test(c.low);
  const meals = isFood
    ? c.day.things.filter((t) => t.state === "on" && isAhead(c.day, t) && t.place === "food")
    : [];
  const thing = c.about ?? c.thing(null, { people: true }) ?? meals.at(-1);
  if (!thing) return false;
  const start = c.nearest(to, thing);
  return c.reschedule(thing, start, start + thing.end - thing.start);
}

/** Work that ends later than they thought, by the hour at which it does. */
export function notOutBefore(c: Clause): boolean {
  const named = c.thing(null, { onlyByName: true }),
    thing = named ?? c.jobs().at(-1);
  if (!thing || thing.doer !== "you") return false;
  const until = c.times.at(-1)!,
    said = c.settled(until, thing.end),
    end = said <= thing.end && !until.start.sure && said + NOON <= MIDNIGHT ? said + NOON : said;
  return end > thing.end && c.reschedule(thing, thing.start, end);
}

/** Dad has to be at the hospital at two, and somebody goes with him. */
export function needsALift(c: Clause): boolean {
  const { who: said, where } = NEEDS_A_LIFT.exec(c.low)!.groups!,
    who = c.people.all.find((p) => p.role !== "you" && c.says(p)) ?? c.people.find(said!),
    [time] = c.times;
  if (!who || who.role === "you" || who.role === "desk" || !time) return false;
  const start = c.settled(time, c.now),
    at = where!.replace(/'?s$/, "");
  c.shock.add.push(
    newThing({
      key: keyFor(c, `take-${who.key}`),
      title: `Take ${c.nameIn(who).replace(/^Your /, "your ")} to the ${at}`,
      place: at === "airport" ? "airport" : at === "station" ? "station" : "clinic",
      where: upper(at),
      start,
      end: start + 60,
      with: [who.key],
      weight: 3,
      firm: ["time", "place", "today"],
    }),
  );
  return true;
}

const WAKING = 7 * 60,
  AT_WORK = /\b(?:at|in) (?:work|the office)\b/;
/** At home or at work for these hours, whatever for. What works there still works. */
export function stayIn(c: Clause): boolean {
  const { start, end } = c.times[0]!;
  // "Between 1 and 4" is no hour of the night.
  const from = start.sure || start.minute >= WAKING ? start.minute : start.minute + NOON;
  return c.block(
    c.people.you,
    from,
    end!.minute,
    c.sounds(AT_WORK) ? (c.day.things.find(({ place }) => place === "work")?.where ?? null) : HOME,
  );
}

/** The bus is gone. If it is not in the day, you are only late. */
export function missed(c: Clause): boolean {
  const what = MISSED.exec(c.low)!.groups!.what!;
  const thing = c.day.things.find(
    (t) => t.state === "on" && isAhead(c.day, t) && t.title.toLowerCase().includes(what),
  );
  if (thing) return c.stuck(thing);
  return /^(?:bus|train|tram|tube|metro|ferry|alarm)$/.test(what) && late(c);
}

/** The train they had in their day is off. A bus nobody spoke of only makes you late. */
export function neverCame(c: Clause): boolean {
  const thing = c.thing(null, { onlyByName: true });
  return thing ? c.stuck(thing) : late(c);
}

const SUPPLY =
  /\b(?:gas|water|power|electricity|electric|internet|wifi|broadband|heating|hot water|phone|signal)(?:'s| is| has| went| gone)* (?:off|out|down|gone|cut)\b/;
export function isOff(c: Clause): boolean {
  const child = c.child();
  if (SCHOOL.test(c.low) && child && !/\b(?:play|concert|trip|run|club)\b/.test(c.low))
    return careFor(c, child, c.now);
  const thing = c.thing() ?? c.taught();
  // "Gas is off, the gas man says not before 1": he is the one who still comes.
  if (thing?.light && SUPPLY.test(c.low)) return false;
  if (thing) return c.stuck(thing);
  const who = c.named();
  return who !== null && who.role === "adult" && c.block(who, c.now, MIDNIGHT, null);
}

/** Your shift starts when your boss says so. It ends when it did. */
export function calledIn(c: Clause): boolean {
  const job = c.jobs()[0],
    to = c.times.at(-1)!;
  if (!job) return false;
  const start = c.nearest(to, job);
  return c.reschedule(job, start, job.end > start ? job.end : start + job.end - job.start);
}

/** "Close up at 6", and they have to stay until 8: no word for work in it, and it is the last thing they do out there. */
const lastOut = (c: Clause): Thing | undefined => {
  const last = c.day.things
    .filter((t) => t.state === "on" && t.doer === "you" && isAhead(c.day, t) && t.place !== "online")
    .toSorted((a, b) => b.end - a.end)[0];
  return last && !last.with.length && last.where !== HOME ? last : undefined;
};

export function stayOn(c: Clause): boolean {
  const jobs = c.jobs(),
    first = c.thing(null) ?? jobs[0] ?? lastOut(c);
  // A working day with lunch in it is in two parts, and it is the last one that gets longer.
  const job = first && (jobs.filter((t) => t.title === first.title).at(-1) ?? first),
    until = c.times.at(-1),
    more = c.length();
  if (!job || (!until && !more)) return false;
  const said = until ? c.settled(until, job.end) : job.end + more!;
  // "Do the late instead, 2 to 10"
  if (until?.end)
    return c.reschedule(job, c.nearest(until, job), firstAfter(c.nearest(until, job), until.end));
  // "Working till 10", in a shift that ends at two, is ten in the evening.
  const end = said <= job.end && until && !until.start.sure && said + NOON <= MIDNIGHT ? said + NOON : said;
  if (end <= job.end) return false;
  return c.reschedule(job, job.start, end);
}

/** "My train is cancelled and I will be two hours late", "my bus is delayed by 40 minutes": then the ways are as long as ever. */
export function lateByRide(c: Clause): boolean {
  allOff(c);
  return late(c);
}

export function slower(c: Clause): boolean {
  // "My train is cancelled", and that train is on the day. All the other ways are as long as they were.
  if (ONE_RIDE.test(c.low) && !NOT_ONLY.test(c.low) && allOff(c)) return true;
  const low = c.low,
    length = c.length(),
    travel = Math.max(c.day.travel, RIDE_MINUTES);
  const ride = length
    ? length
    : /\bthree times|triple\b/.test(low)
      ? travel * 3
      : /\btwice|double|traffic|slow|mess|chaos\b/.test(low)
        ? travel * 2
        : Math.max(travel * 2.5, travel + 30);
  c.shock.travel = Math.max(c.shock.travel ?? 0, Math.ceil(ride / 5) * 5);
  if (hasNoWheels(low)) c.shock.rides = [...new Set([...(c.shock.rides ?? []), ...drivenTo(c)])];
  // A strike does not only slow you down. The train itself is off.
  if (!/\b(?:slow|mess|chaos|delays?|delayed)\b/.test(low)) allOff(c);
  return true;
}

/** Everything you would have driven to. A plane or a run in the park needs no car. */
const drivenTo = ({ day }: Clause): string[] =>
  day.things
    .filter(
      (t) =>
        t.state === "on" &&
        t.doer === "you" &&
        isAhead(day, t) &&
        isAway(t) &&
        !isRide(t) &&
        !ON_FOOT.test(t.title),
    )
    .map(({ key }) => key);
const ON_FOOT = /\b(?:run|jog|walk|hike|ride|cycle|cycling)\b/i;

/** Whoever moves in, or has things brought there, waits for the keys. Nobody else has them either. */
export function notInYet(c: Clause): boolean {
  // "Get the keys at 1" is on the day. Then that is what is later.
  if (c.thing(null, { onlyByName: true })) return false;
  const moving = c.day.things.filter(
    (t) => t.state === "on" && isAhead(c.day, t) && (MOVES_IN.test(t.title) || /^New /.test(t.where)),
  );
  const [first] = moving;
  if (!first) return false;
  const until = c.settled(c.times.at(-1)!, c.now);
  const places = new Set(moving.filter(({ start }) => start < until).map(({ where }) => where));
  for (const place of places.size ? places : [first.where])
    for (const who of c.people.all.filter(({ role }) => role !== "desk"))
      c.block(who, c.now, until, null, place);
  return true;
}
const MOVES_IN =
  /\b(?:movers?|removals?|moving (?:in|van)|unpack\w*|new (?:flat|house|place|home|apartment|studio|office))\b/i;

/** The train is cancelled, and the next one gets you there at ten. Until then you are nowhere. */
export function nowhereUntil(c: Clause): true {
  allOff(c);
  return c.block(c.people.you, c.now, c.settled(c.times.at(-1)!, c.now, undefined, 5), null);
}

/** "No trains today", "the airport is closed": every one of them is off, and the ways in town take longer. */
export function noService(c: Clause): boolean {
  return c.times.length > 0 || /\b(?:flights?|planes?|air|airports?|ferry|ferries|boats?)\b/.test(c.low)
    ? allOff(c)
    : slower(c);
}

const ONE_RIDE =
    /\b(?:train|bus|coach|tram|ferry|boat|flight|plane)(?: (?:to|from|back|home)\b.*?)?(?:'s| is| was| got| has been| just)*(?: just| been)* (?:cancell?ed|off|not running|suspended)\b/,
  NOT_ONLY = /\b(?:no|any|every|all|each|both|strikes?|\w+ delays?)\b/;
function allOff(c: Clause): boolean {
  const off = SERVICES.filter(({ said }) => said.test(c.low)),
    isBy = (t: Thing) => SERVICES.find(({ title }) => title.test(t.title));
  // "Trip to Leeds" from the station is by train, when nothing else is said.
  const all = c.day.things.filter(
    (t) =>
      t.state === "on" &&
      isAhead(c.day, t) &&
      off.some((service) => (isBy(t) ? isBy(t) === service : service.place === t.place)),
  );
  // "No trains after 4" leaves the one in the morning alone.
  const [time] = c.times,
    from = time && c.settled(time, c.now),
    isOff = (t: Thing) =>
      from === undefined ||
      (time!.role === "until" || time!.role === "by" ? t.start < from : t.start >= from);
  for (const t of whichRides(c.low, all.filter(isOff), from)) c.stuck(t);
  return all.some(isOff);
}

/** "12 to 8" is over at eight in the evening. */
const firstAfter = (start: Minute, { minute, sure }: Clock): Minute =>
  [minute, minute + NOON, minute + MIDNIGHT].find((m) => m > start && !(sure && m === minute + NOON))!;
