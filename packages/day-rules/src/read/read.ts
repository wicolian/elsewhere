import { kindOf } from "../kinds.ts";
import { HOME } from "../types.ts";
import type { Block, Day, Firm, Minute, Shock, Thing } from "../types.ts";
import { agree, clock, doThing, isLift, nameThing, upper } from "../words.ts";
import { withoutBrackets } from "./brackets.ts";
import { byItsHour, isNewsByHour } from "./by-its-hour.ts";
import { isJob, sentenceOf } from "./clause.ts";
import { deadlineIn, waitsFor } from "./deadline.ts";
import { fitted, fromHome } from "./fit.ts";
import { Helpers } from "./helpers.ts";
import { nearIn } from "./near.ts";
import { isSameTime, namedIn, toldAgain } from "./new-times.ts";
import { isInTrouble, whoIsOnlyMet } from "./only-met.ts";
import { People } from "./people.ts";
import { SOMEBODY_NEW, clauses, cuts, piecesIn } from "./pieces.ts";
import type { Piece } from "./pieces.ts";
import { meantBy } from "./not-to-miss.ts";
import { remarked, remarksIn, withoutRemarks } from "./remarks.ts";
import type { Remark } from "./remarks.ts";
import {
  CALLED_IN,
  HALF_DAY,
  IN_REPAIR,
  IS_OVER,
  isMishap,
  isNewMishap,
  LATE,
  NOT_OUT_BEFORE,
  NOT_READY,
  NOT_STARTED,
  OFF_SCHOOL,
  SCHOOL,
  ONLY_LEFT,
  ONLY_WHEN,
  OVERSLEPT,
  soundsWrong,
  STAY_IN,
  STAY_ON,
} from "./sounds.ts";
import { isArrival, isAwayNews, shutsBefore } from "./wrong-places.ts";
import { isStillOn, soonIn } from "./soon.ts";
import { isTalk, withoutOpening } from "./talk.ts";
import { flat, inside } from "./text.ts";
import type { Span } from "./text.ts";
import { deskOf, firmOf, kindSaid, placeOf } from "./things.ts";
import { tidy } from "./tidy.ts";
import { timesIn } from "./times.ts";
import type { Time } from "./times.ts";
import { titleOf } from "./title.ts";
import type { Named } from "./title.ts";
import { hurtBy, hurtByVisit } from "./hurt.ts";
import type { Hurt } from "./hurt.ts";
import { isSameNews } from "./same-news.ts";
import { isReworded, narrow, reworded } from "./reword.ts";
import { asOneVisit } from "./visit.ts";
import { asVisit, atTheShop, isAtWork, isForToday, isTheirsToBring, runsIt, visitsIn } from "./window.ts";
import type { Visit } from "./window.ts";
import { isBy, whenOf } from "./when.ts";
import type { Draft } from "./when.ts";
import { isAsking } from "./wishes.ts";
import { wrongWith } from "./wrong.ts";

/** "Ana just called, food poisoning": Ana has it, and not whoever types. As long as before, because every letter keeps its place. */
const CALLED_ILL =
  /(?<=\p{L} (?:just |has )?)(?<called>called|rang|phoned|texted|messaged)[,:] (?=(?:she|he)?(?:food poisoning|flu|migraine|fever|covid|stomach bug|sick|ill)\b)/giu;

export type Reading = {
  /** The day it is about, with everything new in it. What went wrong is not in it yet: `applyShock(day, shock)`. */
  day: Day;
  shock: Shock | null;
  /** Which stretch of the text became which thing. `thing` is null where the text says what went wrong. */
  pieces: (Span & { thing: string | null; guessed: Guessed[] })[];
  /** What it left out, and what it took one way when another was as good. In the order of the text. */
  unsure: (Span & { kind: "left out" | "guessed"; says: string })[];
  /** Everything they say went wrong, one by one, in the order of the text. Also what no plan can do anything about. */
  troubles: (Span & Hurt)[];
};
/** half: morning or evening. start: right after the thing before. end: how long such a thing takes. */
export type Guessed = "half" | "start" | "end";

const SAYS_WHAT = /^[\s,.;!]*(so i can't\b|that changes nothing\b)/;

/** "The school called, I need to pick her up at 11": that is eleven in the morning. */
const SCHOOL_CALLS =
    /\b(?:school|nursery|kindergarten|daycare|preschool|teacher) (?:has |have |had )?(?:just )?(?:called|calls|rang|phoned|texted|messaged|says|said)\b/,
  MY_CHILD = /\b(?:my|our) (?:son|daughter|kid|child|boy|girl)\b/i,
  HOW_THEY_ARE = /(\p{Lu}\p{L}+)(?:'s| is| has| had| just| got| threw| feels| was| fell| hurt) /u,
  FETCHES_ONE = /^(?:go (?:and )?)?(?:pick|collect|fetch|get)(?: up)? (?:him|her)(?: up)?$/i;

/** Longer than any day somebody types in. The rest is not read. */
const MOST = 4000;
/** Minutes between two places, when nobody said. */
const TRAVEL = 20;

type About = { minute: Minute; day?: Day };
/** Plain words into a day, by rules only: "9 standup, 11 dentist, pick up Leo at 3". Never throws, and never hides a guess. */
export function read(text: string, about: About): Reading {
  const { firsts, ...reading } = readWith(text, about, []);
  const last = firsts.length ? (({ firsts: _, ...again }) => again)(readWith(text, about, firsts)) : reading;
  return { ...last, day: { ...last.day, things: last.day.things.map(asTyped) } };
}

/** The day keeps the very same thing when nothing in it was reworded. */
const asTyped = (thing: Thing): Thing =>
  narrow(thing.title + thing.where) === thing.title + thing.where
    ? thing
    : { ...thing, title: narrow(thing.title), where: narrow(thing.where) };

/** `firsts`: where they say that something moved, and that is the first we hear of it. Then it is a thing at its new hour. */
function readWith(
  text: string,
  { minute, day: about }: About,
  known: readonly number[],
): Reading & { firsts: number[] } {
  const { text: heard, visits } = visitsIn(
    reworded(
      text.slice(0, MOST),
      about?.things.map(({ title }) => title),
    ),
    about?.things ?? [],
  );
  const { text: tidied, typed } = tidy(
      asOneVisit(heard.replace(CALLED_ILL, "$<called>  ")),
      !about?.things.length,
    ),
    remarks = remarksIn(tidied),
    whole = withoutOpening(withoutRemarks(tidied, remarks)),
    { text: source, asides } = withoutBrackets(whole),
    low = flat(source);
  const quoted = (span: Span) => inside(text, typed(span)).replace(/\s+/g, " ");
  /** "and my laptop died" is asked about without the "and". */
  const bare = (words: string) => words.replace(/^(?:and|but|also|plus) /i, "");
  const people = new People(about, source);
  const before: Day = about ?? { minute, travel: TRAVEL, wrong: null, people: [], things: [], blocks: [] };
  const unsure: Reading["unsure"] = [],
    pieces: Reading["pieces"] = [],
    troubles: Reading["troubles"] = [];
  const ask = (span: Span, kind: "left out" | "guessed", says: string) => {
    if (quoted(span)) unsure.push({ ...typed(span), kind, says });
  };

  const helpers = new Helpers(people, before.minute, isInTrouble(before)),
    gone: Gone[] = [];
  const visitIn = (c: Span) => {
    const { from, to } = typed(c);
    return visits.find((one) => one.from < to && one.to > from);
  };
  const told = clauses(low).flatMap((c) => (visitIn(c) ? [c] : withoutHelp(source, c, helpers, gone)));
  // An aside is about help, or bad news, or for nobody but themselves.
  const added = asides
    .flatMap((aside) =>
      clauses(flat(inside(whole, aside))).map((c) => ({ from: aside.from + c.from, to: aside.from + c.to })),
    )
    .filter((c) => !helpers.hears(inside(whole, c)) && soundsWrong(asItsOwn(inside(whole, c))));
  // "Bruno can only talk at 5" is news about the call with Bruno. When there is none, it is a new thing, or help.
  const agreed = [
    ...before.things.flatMap(({ title, with: others, state }) =>
      state === "on"
        ? [
            title,
            ...before.people.filter((p) => p.role !== "you" && others.includes(p.key)).map((p) => p.name),
          ]
        : [],
    ),
    ...piecesIn(
      source,
      told.filter((c) => !soundsWrong(inside(low, c)) && !ONLY_WHEN.test(inside(low, c))),
    ).flatMap(({ words, time }) => (time ? [words] : [])),
  ].map((title) => ({ title, of: title }));
  // "Dad must not look after Leo" is what they want, and sounds just like bad news about Dad.
  const isBad = (said: string) =>
    (soundsWrong(said) && !isAsking(said)) ||
    (ONLY_WHEN.test(said) && namedIn(said, agreed) !== null) ||
    isAwayNews(said, agreed) ||
    (!!before.things.length && STAY_IN.test(said));
  const all = [
    ...goesOn(
      low,
      told.flatMap((c) => splitWrong(low, c, isBad)),
    ),
    ...added,
  ].sort(inOrder);
  const saidIn = (c: Span) => (added.includes(c) ? asItsOwn(inside(whole, c)) : inside(source, c));
  // "Train at 5:40, dinner at 8. No 5:40 train today": what they told us a moment ago has an hour as well.
  const timed = piecesIn(
    source,
    all.filter((c) => !added.includes(c) && !soundsWrong(inside(low, c))),
  ).flatMap(({ from, words, time }) => (time ? [{ from, title: words, start: time.start.minute }] : []));
  const isWrong = (c: Span) =>
    added.includes(c) ||
    isBad(inside(low, c)) ||
    shutsBefore(
      inside(low, c),
      timed.filter(({ from }) => from < c.from),
    ) ||
    isNewsByHour(inside(low, c), [...before.things, ...timed.filter(({ from }) => from < c.from)]);
  const drafts: Draft[] = [],
    news = new Map<Span, Draft | Thing>(),
    /** What happened, and nobody knows what it does to the day. */
    mishaps: Span[] = [];
  /** "Vilma wants the report by 2 now": the one from before, by another hour. */
  const deadlineAgain = (piece: Piece) =>
    isBy(piece)
      ? toldAgain(low, { ...piece, words: `${deadlineIn(piece.words, people).words.trim()} now` }, [
          ...before.things.flatMap((t) =>
            t.due ? [{ title: t.title, minute: t.due.by, of: t as Draft | Thing }] : [],
          ),
          ...drafts.flatMap((d) =>
            isBy(d.piece) ? [{ title: d.thing.title, minute: d.piece.time!.start.minute, of: d }] : [],
          ),
        ])
      : null;
  /** "Cake delivery 12:30, must be there by 1" */
  const thereBy = new Map<Draft, Time>();
  const take = (given: Piece) => {
    const soon = given.time ? null : soonIn(inside(source, given), before.minute);
    const piece: Piece = soon
      ? {
          ...given,
          ...{ words: soon.words, minutes: null },
          time: {
            ...given,
            ...{ role: "at", start: { minute: soon.at, sure: true, digital: true }, end: null },
          },
        }
      : given;
    // "My shift starts at 11 now" gives the shift from before a new time.
    const again =
      deadlineAgain(piece) ??
      toldAgain(low, piece, [
        ...before.things.map((t) => ({ title: t.title, minute: t.start, of: t as Draft | Thing })),
        ...drafts.flatMap((d) =>
          d.piece.time ? [{ title: d.thing.title, minute: d.piece.time.start.minute, of: d }] : [],
        ),
      ]);
    if (again && !isSameTime(piece.time!, again.minute))
      news.set({ from: piece.from, to: piece.to }, again.of);
    if (again) return;
    // "The 5:40 is fine": that is on the day, and no second thing at that hour.
    if (/^\W*(?:the|my|our) /.test(inside(low, piece)) && byItsHour(inside(low, piece), before.things)?.leads)
      return ask(piece, "left out", `What should I do with "${quoted(piece)}"? I left it out.`);
    const draft = draftOf(piece, people, drafts.at(-1));
    const meant =
      !draft && piece.time
        ? namedIn(
            inside(low, piece),
            before.things.map((t) => ({ title: t.title, of: t as Draft | Thing })),
          )
        : null;
    const last = drafts.at(-1);
    if (draft) drafts.push(draft);
    else if (last?.piece.time && piece.time && THERE_BY.test(inside(low, piece)))
      thereBy.set(last, piece.time);
    else if (meant) news.set({ from: piece.from, to: piece.to }, meant);
    else if (!isTalk(inside(low, piece)) && !isTalk(piece.words) && !IS_OVER.test(inside(low, piece))) {
      if (!piece.time) mishaps.push(...mishapsIn(low, piece));
      ask(piece, "left out", `What should I do with "${quoted(piece)}"? I left it out.`);
    }
  };
  for (const piece of piecesIn(
    source,
    all.filter((c) => !isWrong(c)),
  ))
    take(piece);
  all.push(...news.keys());
  // "Exam at 1.30, lunch, then the exam": they come back to what they told us already.
  for (const again of drafts.filter(
    (d) =>
      !d.piece.time &&
      drafts.some((o) => o.piece.time && o.thing.title.toLowerCase() === d.thing.title.toLowerCase()),
  ))
    drafts.splice(drafts.indexOf(again), 1);

  // "Night shift finished at 7am", said at seven.
  for (const over of drafts.filter(({ piece }) => isOverAlready(inside(low, piece), piece, before.minute))) {
    pieces.push({ ...typed(over.piece), thing: null, guessed: [] });
    drafts.splice(drafts.indexOf(over), 1);
  }
  fetchedBack(drafts, people);
  visitsOut(drafts);

  // "Jo is away" is bad news for lunch with Jo. For anybody else it only says who not to ask.
  const isNeeded = (who: string) =>
    [...before.things, ...drafts.map((d) => d.thing)].some((t) => t.doer === who || t.with.includes(who));
  const isClose = (who: string) => before.people.some((p) => p.key === who && !p.met);
  for (const c of gone)
    // After "the car broke down", "Dad can only come after 4" is an answer. Somebody they only meet offers nothing.
    if (
      !(ONLY_WHEN.test(inside(low, c)) && isInTrouble(before) && c.who.every(isClose)) &&
      c.who.some((who) => isNeeded(who) || (before.people.some((p) => p.key === who) && isWrong(c)))
    ) {
      helpers.forget(c.who);
      all.push(c);
    }
  all.sort(inOrder);

  for (const c of all.filter((c) => isWrong(c) && !news.has(c))) {
    const late = LATE_WITH_ITS_HOUR.exec(inside(low, c)),
      [piece] = late ? piecesIn(source, [{ from: c.from, to: c.from + late.groups!.what!.length }]) : [];
    if (
      !piece?.time ||
      [...before.things.map((t) => t.start), ...drafts.map((d) => d.piece.time?.start.minute)].some(
        (at) => at !== undefined && (at - piece.time!.start.minute) % (12 * 60) === 0,
      )
    )
      continue;
    const draft = draftOf(piece, people, undefined);
    if (draft) {
      drafts.push(draft);
      news.set(c, draft);
    }
  }

  // "My boss wants me in at 12" moves the shift they told us about. When they told us about none, it is one.
  const hasJob = [...before.things, ...drafts.map((d) => d.thing)].some((t) => t.doer === "you" && isJob(t));
  const wrong = all
    .filter((c) => isWrong(c) || news.has(c) || gone.includes(c as Gone))
    .filter((c) => {
      const [time] = timesIn(low, c);
      if (known.includes(c.from)) {
        const at = timesIn(low, c).at(-1)!,
          // "From 11 to 1" is no two hours here. It is where it was, and where it is.
          time = { ...at, role: "at" as const, start: at.end ?? at.start, end: null };
        take({ ...c, words: movedIn(low, c)!, time, ...PLAIN });
        return false;
      }
      if (hasJob || !time || !CALLED_IN.test(inside(low, c))) return true;
      // It is still to come: "be in at 4", said in the morning, is this afternoon.
      const { start } = time,
        isAhead = start.sure || start.minute > before.minute;
      take({
        ...c,
        words: "work",
        time: isAhead ? time : { ...time, start: { ...start, minute: start.minute + 12 * 60, sure: true } },
        ...PLAIN,
      });
      return false;
    });
  drafts.sort((a, b) => a.piece.from - b.piece.from);
  // "Take Dad to dialysis at 9, collect Dad at 1": nobody sits there with him. And whoever is dropped somewhere is fetched there.
  for (const [i, brought] of drafts.entries()) {
    const fetched = drafts.slice(i + 1).find((d) => isBackFrom(brought.thing, d.thing));
    if (!fetched) continue;
    if (!brought.piece.minutes && !brought.piece.time?.end)
      brought.piece = { ...brought.piece, minutes: DROPPING };
    if (!/ (?:from|at) /i.test(fetched.thing.title) && brought.thing.place !== "home") {
      const { place, where } = brought.thing;
      fetched.thing = { ...fetched.thing, place, where };
    }
  }

  const isNews = (visit: Visit | undefined) =>
    !!visit &&
    (visit.isNew ||
      clauses(flat(text.slice(0, visit.from)))
        .slice(-1)
        .some((c) => isBroken(inside(flat(text), c))));
  const comes = new Map<Draft, Visit>();
  for (const draft of drafts) {
    const visit = draft.piece.time && visitIn(draft.piece);
    if (visit && ![...comes.values()].includes(visit)) comes.set(draft, visit);
  }
  const runs = drafts.filter((d) => !comes.has(d) && runsIt(d.thing));
  if (runs.length)
    for (const d of drafts.filter(({ thing }) => isTheirsToBring(thing))) {
      d.thing = {
        ...d.thing,
        ...{ place: "other", where: d.thing.title, light: false, weight: 2, firm: ["today"] },
      };
      d.piece = { ...d.piece, minutes: d.piece.minutes ?? HANDING_OVER };
    }
  // The new flat is not where they woke up.
  for (const { thing } of drafts) {
    const [, to] = NEW_HOME.exec(thing.title) ?? [];
    if (to && thing.where === HOME)
      Object.assign(thing, { place: "other", where: `New ${to.toLowerCase()}` });
  }
  // "Open 9, close 4" is what somebody does, and "the open" is a golf match.
  for (const { thing } of drafts)
    if (/^(?:open|close)$/i.test(thing.title))
      Object.assign(thing, { title: `${thing.title} up`, ...(thing.place === "other" ? AT_WORK : {}) });
  const isAtShop = (visit: Visit) =>
      runs.length > 0 && isAtWork(visit, text.slice(Math.max(0, visit.from - WHAT_BROKE), visit.to)),
    work = [...comes.values()].some(isAtShop) ? { place: "work" as const, where: "Work" } : null;
  if (runs.length) for (const d of drafts) if (!comes.has(d)) d.thing = atTheShop(d.thing, work);
  for (const [draft, visit] of comes) {
    const desk = visit.who && people.desk(visit.who, "home").key,
      shop = isAtShop(visit) ? work : null;
    draft.thing = asVisit(draft.thing, visit, desk, shop);
    if (!visit.goThere) draft.kind ??= kindOf("plumber");
  }

  const titles = [...before.things, ...drafts.map((d) => d.thing)];
  for (const d of drafts)
    if (isForToday(d.thing, titles))
      d.thing = { ...d.thing, firm: [...new Set<Firm>([...d.thing.firm, "today"])] };

  const matters: Draft[] = [],
    open: Remark[] = [];
  for (const one of remarks) {
    const last = all.findLast((c) => c.from < one.from),
      draft = last && drafts.findLast(({ piece }) => piece.from < last.to && piece.to > last.from);
    if (!draft) open.push(one);
    else if (one.means === "matters") matters.push(draft);
    else draft.thing = remarked(draft.thing, one.means);
  }

  const isShared = ({ with: all }: Thing) =>
    people.all.some(({ key, role }) => role !== "child" && role !== "you" && all.includes(key));
  const rows: { thing: Thing; draft: Draft; guessed: Guessed[] }[] = [];
  const called = SCHOOL_CALLS.exec(low);
  if (called)
    for (const draft of drafts) if (draft.piece.from > called.index) fetchedFromSchool(draft, people, source);
  for (const [i, when] of whenOf(drafts, before.minute, before.travel, before.things, comes).entries()) {
    const draft = drafts[i]!,
      { piece, thing } = draft,
      name = nameThing(thing),
      what = doThing(thing);
    if (!when) {
      if (!piece.time) mishaps.push(...mishapsIn(low, piece));
      // "Let the plumber in" has the hour at which the plumber comes, and nobody lets them in when they like.
      const guest = LET_IN.exec(quoted(piece))?.[1];
      if (guest && drafts.some((d) => d !== draft && d.piece.time && isSameGuest(d.thing.title, guest))) {
        pieces.push({ ...typed(piece), thing: null, guessed: [] });
        continue;
      }
      ask(
        piece,
        "left out",
        guest
          ? `When does the ${guest} come?`
          : what
            ? `What time do you want to ${what}?`
            : `What time ${agree(thing, "is")} ${name}?`,
      );
      continue;
    }
    if (when.says) ask(piece, "guessed", when.says);
    const start = Math.round(when.start),
      end = Math.max(Math.round(when.end), start + 5);
    rows.push({
      draft,
      guessed: when.guessed,
      thing: {
        ...thing,
        key: keyOf(thing.title, [...before.things, ...rows.map((r) => r.thing)]),
        start,
        end,
        // They can't miss it, and can still do it sooner.
        ...(when.due && !when.due.begins && thing.sure
          ? { firm: thing.firm.filter((what) => what !== "time") }
          : {}),
        ...(when.due
          ? {
              due: {
                by: Math.round(when.due.by),
                to: when.due.begins ? null : draft.waits,
                ...(when.due.begins ? { begins: true as const } : {}),
              },
            }
          : when.guessed.includes("start")
            ? { ours: true as const }
            : {}),
        ...(piece.time?.end && isShared(thing) ? { whole: true as const } : {}),
      },
    });
    const by = thereBy.get(draft)?.start.minute;
    if (by === undefined) continue;
    const row = rows.at(-1)!;
    row.thing.due = { by: by < start ? by + 12 * 60 : by, to: null, begins: true };
  }
  for (const { draft, thing, guessed } of rows)
    pieces.push({ ...typed(draft.piece), thing: thing.key, guessed });

  const planned = [...before.things, ...rows.map((r) => r.thing)];
  const placed = rows.map((r) => fromHome(r.thing, planned));
  const { things, travel } = fitted(
    rows.map((r, i) => ({
      thing: placed[i]!,
      guessed: { start: r.guessed.includes("start"), end: r.guessed.includes("end") },
      isNew: isNews(comes.get(r.draft)),
    })),
    { ...before, people: people.all },
    keyOf,
  );
  // Whatever was known about somebody's day, they have just told us better.
  const blocks = before.blocks.filter((b) => !helpers.has(b.who));
  let day: Day = {
    ...before,
    travel,
    people: people.all,
    // It counts for more than it would, and is still not what the day is about.
    things: standsOut(before.things, things).map((one) =>
      matters.some((d) => rows.some((r) => r.draft === d && r.thing.key === one.key))
        ? remarked(one, "matters")
        : one,
    ),
    blocks: [...blocks, ...helpers.blocksWith([...before.things, ...things], blocks)],
  };

  const aboutWhat = (of: Draft | Thing | undefined) =>
    of && "piece" in of ? (rows.find((r) => r.draft === of)?.thing.key ?? null) : (of?.key ?? null);
  let shock: Shock | null = null;
  const firsts: number[] = [];
  // Each stands by itself now, so none of them starts with the "and" that joined it to the one before.
  const alone = (span: Span) => {
    const { from, to } = typed(span),
      start = from + JOINS.exec(text.slice(from, to))![0].length;
    return { from: start < to ? start : from, to };
  };
  for (const one of mishaps) troubles.push({ ...alone(one), ...hurtBy(day, null) });
  if (wrong.length) {
    const trouble = wrongWith(
      { ...day, people: people.all.filter((p) => helpers.has(p.key) || isIn(p.key, before, day, null)) },
      wrong.map((c) => ({
        said: aboutIt(saidIn(c), c, all, drafts),
        about: aboutWhat(news.get(c)),
        ...(isReworded(saidIn(c), quoted(c)) ? { own: bare(quoted(c)) } : {}),
        then: rows.filter((r) => r.draft.piece.from >= c.to).map((r) => r.thing.key),
        fetched: rows.filter((r) => r.draft.byDay).map((r) => r.thing.key),
      })),
      people,
    );
    for (const [i, c] of wrong.entries()) {
      const moved = trouble.missed.includes(i) ? movedIn(low, c) : null;
      // "The meeting moved to 3" may well be the sync they told us about. That is for them to say. And "to 3 tomorrow" is
      // not on the day they are in the middle of.
      const isElsewhen = before.things.length > 0 && /\btomorrow\b/.test(inside(low, c));
      if (moved && !isElsewhen && !planned.some(({ title }) => kindOf(title) === kindOf(moved)))
        firsts.push(c.from);
      const isMissed = trouble.missed.includes(i),
        // "My laptop died. So I can't do the call": they say what it changes in the next breath.
        next = isMissed ? SAYS_WHAT.exec(low.slice(c.to))?.[1] : undefined;
      if (isMissed && !next) ask(c, "left out", `What does "${bare(quoted(c))}" change in your day?`);
      else pieces.push({ ...typed(c), thing: null, guessed: [] });
      const { from, to } = alone(c);
      if (from < to && !next?.startsWith("so"))
        troubles.push({ from, to, ...hurtBy(day, trouble.each[i]!, trouble.guessedWay[i]) });
    }
    // Leo is ill, and has a fever: both keep him at home, and that is said once.
    for (const g of trouble.guessed.filter(
      ({ says }, i, all) => all.findIndex((one) => one.says === says) === i,
    ))
      ask(wrong[g.clause]!, "guessed", g.says);
    if (trouble.missed.length < wrong.length) shock = trouble.shock;
    asOneTrouble(troubles);
  }
  // What broke, and who comes for it and when, is one trouble: "the fridge died, and the repairman can only come from 12 to 2".
  for (const [draft, visit] of comes) {
    const key = rows.find((r) => r.draft === draft)?.thing.key,
      thing = day.things.find((t) => t.key === key);
    if (!thing) continue;
    const [desk] = thing.with,
      from = thing.start;
    const blocks: Block[] =
      visit.isOpen && desk && !thing.firm.includes("time") && from > day.minute
        ? [
            {
              ...{ key: `${desk}-not-yet`, who: desk, from: day.minute, until: from, where: null },
              why: `${visit.who} can't come before ${clock(from)}.`,
            },
          ]
        : [];
    day = { ...day, blocks: [...day.blocks, ...blocks] };
    // "Sleep in between, and the boiler man is coming": only what sounds broken is what he comes for.
    const broke = [
      ...troubles.filter((one) => !one.acts),
      ...unsure.filter((one) => one.kind === "left out" && isBroken(flat(text.slice(one.from, one.to)))),
    ].filter((one) => isNextTo(text, one, visit));
    if (!broke.length && !troubles.some((one) => isNextTo(text, one, visit))) continue;
    const told = {
      from: Math.min(visit.from, ...broke.map((one) => one.from)),
      to: Math.max(visit.to, ...broke.map((one) => one.to)),
    };
    for (const one of troubles.filter((one) => one.from >= told.from && one.to <= told.to))
      troubles.splice(troubles.indexOf(one), 1);
    troubles.push({ ...told, ...hurtByVisit(day, thing) });
    const says = sentenceOf(text.slice(told.from, told.to).replace(/\s+/g, " "));
    shock = shock
      ? { ...shock, says: `${shock.says} ${says}` }
      : { says, blocks: [], add: [], move: [], stuck: [], travel: null };
  }
  // Told twice is still one trouble.
  for (const one of [...troubles].sort(inOrder)) {
    const said = ({ from, to }: Span) => text.slice(from, to),
      first = troubles.find((other) => other.from < one.from && isSameNews(said(other), said(one)));
    if (!first || !troubles.includes(one)) continue;
    troubles.splice(troubles.indexOf(one), 1);
    const breaks = [...new Set([...first.breaks, ...one.breaks])],
      to = isNextTo(text, first, one) ? one.to : first.to;
    troubles[troubles.indexOf(first)] = { ...(first.acts ? first : one), breaks, from: first.from, to };
  }
  // The boiler broke, and somebody has to let the plumber in: then the hour he comes is all there is to ask.
  if (unsure.some(({ says }) => IS_VISIT.test(says)))
    for (const one of unsure.filter(
      ({ from, to, says }) => says.startsWith("What does") && isBroken(flat(text.slice(from, to))),
    ))
      unsure.splice(unsure.indexOf(one), 1);
  // The carer cancelled, and "no one for Mum" is what that comes to.
  if (troubles.some(({ acts }) => acts))
    for (const one of unsure.filter(
      ({ from, to, says }) =>
        /^What should I do with/.test(says) && NOBODY_THERE.test(flat(text.slice(from, to))),
    ))
      unsure.splice(unsure.indexOf(one), 1);
  // Whoever takes the news in gives the thing what they said about it.
  for (const one of open)
    if (one.means === "matters" || !meantBy(day, shock, tidied, one))
      ask(one, "left out", `What does "${bare(quoted(one))}" change in your day?`);
  day = { ...day, people: people.all.filter((p) => helpers.has(p.key) || isIn(p.key, before, day, shock)) };
  const helps = day.blocks.filter((one) => !before.blocks.includes(one)).map(({ who }) => who);
  day = { ...day, people: whoIsOnlyMet(before, day, text, helps) };
  if (text.length > MOST)
    unsure.push({
      from: MOST,
      to: text.length,
      kind: "left out",
      says: "That is a lot of text. I stopped reading here.",
    });
  return {
    firsts,
    day,
    shock,
    pieces: pieces.filter((p) => p.from < p.to).sort(inOrder),
    unsure: unsure.sort(inOrder),
    troubles: troubles.sort(inOrder),
  };
}

/** How far before the visit somebody says what broke. */
const WHAT_BROKE = 80,
  /** Out of the van, sign here, and gone. */
  HANDING_OVER = 30;
const isBroken = (said: string) => soundsWrong(said) || isMishap(said);
/** Nothing but a full stop or an "and" between them. */
const isNextTo = (text: string, one: Span, visit: Span) =>
  /^[\s,.;:!-]*(?:(?:and|but|so|because|cos|now|the)\b[\s,.]*)*$/i.test(
    one.to <= visit.from ? text.slice(one.to, visit.from) : text.slice(visit.to, one.from),
  ) &&
  (one.to <= visit.from || one.from >= visit.to);

const NOBODY_THERE =
  /^\W*(?:(?:so|and|now) )*(?:there(?:'s| is) )?(?:no ?one|nobody) (?:else )?(?:for|with|to (?:look after|sit with|be with|mind|help))\b[^\d]*$/;
const NEW_HOME = /\bat (?:the|our|my) new (flat|house|place|home|apartment|studio|office)\b/i;
const AT_WORK = { place: "work", where: "Work" } as const;
const IS_VISIT = /^When does the .+ come\?$/;
/** "The school called, my daughter has a fever": the second half says why, and changes nothing more. So it is one trouble. */
function asOneTrouble(troubles: Reading["troubles"]) {
  for (const [i, one] of [...troubles.entries()].reverse()) {
    const last = troubles[i - 1];
    if (!last?.acts || !one.acts || one.breaks.length || one.adds.length || one.way !== null) continue;
    if (!last.breaks.length && !last.adds.length) continue;
    if (one.from - last.to > 5 || one.isByBus || !one.hits.every((key) => last.hits.includes(key))) continue;
    last.to = one.to;
    troubles.splice(i, 1);
  }
}
/** They said that it is over, and by the clock it is. */
const isOverAlready = (said: string, { time }: Piece, now: Minute) =>
  /\b(?:finished|ended|got off|is over) (?:at |around )?\d/.test(said) &&
  time !== null &&
  time.start.sure &&
  time.start.minute <= now;
/** "Take Dad to dialysis at 9, collect him at 1": it is Dad, and he is where they took him. */
function fetchedBack(drafts: Draft[], people: People) {
  for (const [i, draft] of drafts.entries()) {
    const [, verb, whom] = /^(pick up|collect|fetch|get) (him|her|them)\b/i.exec(draft.thing.title) ?? [];
    if (!verb || !whom) continue;
    const there = drafts
      .slice(0, i)
      .findLast(
        ({ thing }) => BRINGS_THEM.test(thing.title) && thing.with.some((key) => !isDesk(people, key)),
      );
    const who =
      there && people.all.find(({ key }) => key === there.thing.with.find((one) => !isDesk(people, one)));
    if (!who) continue;
    const { place, where } = there.thing;
    draft.thing = {
      ...draft.thing,
      title: draft.thing.title.replace(new RegExp(`\\b${whom}\\b`, "i"), who.name),
      ...{ place, where, with: [who.key], weight: 2, firm: ["place", "today"] },
    };
    draft.piece = { ...draft.piece, minutes: draft.piece.minutes ?? DROPPING };
  }
}
/** The school called, and there is only one child it can be about. */
function fetchedFromSchool(draft: Draft, people: People, said: string) {
  if (draft.child) draft.byDay = /^(?:go (?:and )?)?(?:pick|collect|fetch|get)\b/i.test(draft.thing.title);
  if (draft.child || !FETCHES_ONE.test(draft.thing.title)) return;
  const named = MY_CHILD.exec(said)?.[0] ?? HOW_THEY_ARE.exec(said)?.[1],
    found = named ? people.find(named, { child: true }) : null,
    [child, more] = found ? [found] : people.all.filter(({ role }) => role === "child");
  if (child?.role !== "child" || more) return;
  draft.byDay = true;
  draft.child = child;
  draft.thing = {
    ...draft.thing,
    title: `Pick up ${child.name.replace(/^Your /, (own) => own.toLowerCase())}`,
    ...{ place: "school", where: "School", with: [child.key], weight: 2, firm: ["time", "place", "today"] },
  };
}
const isDesk = (people: People, who: string) =>
  people.all.some(({ key, role }) => key === who && role === "desk");
/** A nurse goes from one home visit to the next, and none of them is at the nurse's own home. */
function visitsOut(drafts: Draft[]) {
  if (!drafts.some(({ thing }) => SEES_PATIENTS.test(thing.title))) return;
  for (const [i, draft] of drafts.filter(({ thing }) => /^home visits?\b/i.test(thing.title)).entries())
    draft.thing = { ...draft.thing, place: "other", where: i ? `Home visit ${i + 1}` : "Home visit" };
}
const SEES_PATIENTS = /\b(?:clinic|antenatal|postnatal|ward|surgery hours|patients?|handover|rounds)\b/i;
/** "Let the repair man in" */
const LET_IN =
  /^(?:.* )?let (?:the |a |my |our )?((?!me\b|him\b|her\b|them\b|it\b)[\p{L}-]+(?: [\p{L}-]+){0,2}?)(?: in\b.*)?$/iu;
const isSameGuest = (title: string, guest: string) =>
  title.toLowerCase().replace(/ /g, "").includes(guest.toLowerCase().replace(/ /g, ""));
const THERE_BY =
  /^\W*(?:(?:and|but|it|i|we|they) )*(?:must|has to|have to|needs? to|got to|gotta|should) (?:be|get|arrive) (?:there|here|delivered|set up)(?: at the latest)? by\b/;

const DROPPING = 15,
  BRINGS_THEM = /^(?:take|bring|drop|drive|walk)\b/i,
  FETCHES_THEM = /^(?:pick up|collect|fetch|get)\b/i;
const isBackFrom = (brought: Thing, fetched: Thing) =>
  BRINGS_THEM.test(brought.title) &&
  FETCHES_THEM.test(fetched.title) &&
  brought.with.some((who) => fetched.with.includes(who));

/** What stands around a thing in a list, when it is in none. */
const PLAIN = { minutes: null, part: null, under: null, isNext: false, opens: false } as const;

/** "My dentist is moved to 1", "the flight got pushed back from 4 to 6" */
const MOVED_TO =
  /^\W*(?:(?:and|but|so|also|oh|now) )*(?:(?:my|the|our) )?(?<what>[^\d,]+?)(?:'s| is| was| has| have| got| just| been| now)* (?:moved|rescheduled|pushed|postponed|shifted|changed|brought forward)(?: back| forward)?(?: from .*)? (?:to|until|till|for) /;
/** What moved to another hour, when it is something people do at an hour. Nothing else may be said after that hour. */
function movedIn(low: string, span: Span): string | null {
  const what = MOVED_TO.exec(inside(low, span))?.groups!.what,
    [first, second] = timesIn(low, span),
    to = second ?? first;
  const isAll =
    to &&
    /^\W*(?:(?:now|today|tonight|tomorrow|instead)\W*)*$/.test(low.slice(to.to, span.to)) &&
    (!second || /\bfrom\W*$/.test(low.slice(span.from, first!.from)));
  return what && isAll && kindOf(what) ? what : null;
}

const JOINS = /^\s*(?:(?:and|but|so|also|plus|then|oh|because)\b[\s,]*)*/i;
const inOrder = (a: Span, b: Span) => a.from - b.from;

/** "Dentist at 3 is running an hour late", when nobody spoke of a dentist before: that is where it was, and then the news about it. */
const LATE_WITH_ITS_HOUR = /^(?<what>[^,]*?\d[^,]*?)(?:'s| is| are)\b[^,]*\b(?:late|behind|delayed)\b/;

type Gone = Span & { who: readonly string[] };
/** "Sam can drive and my neighbour Jo is home": the second half is about somebody else. */
const AND_SOMEBODY =
  /\s(?:and|but|while) (?=(?:my |our |the )?(?!(?:i|he|she|it|they|we|that|so|then)\b)[\p{L}-]+(?: \p{Lu}[\p{L}-]+)?(?:'s| is| are| can| could| will| might| has| works?)\b)/giu;
const SAYS_ENOUGH = /(?:\w's|\b(?:is|are|can|can't|could|will|might|has|works?|isn't|won't))\b/i;

/** Takes out who can help. "I have a fever and Tom can help" is one of those, and one that is not. */
function withoutHelp(source: string, span: Span, helpers: Helpers, gone: Gone[]): Span[] {
  const isHelp = (part: Span) => {
    const heard = helpers.hears(inside(source, part));
    // "Bruno is only free after 4" may be an offer to help. With a call at 11 in the day it is news about that.
    if (heard === "gone" || (heard && ONLY_WHEN.test(flat(inside(source, part)))))
      gone.push({ ...part, who: helpers.last });
    return heard !== null;
  };
  for (const m of inside(source, span).matchAll(AND_SOMEBODY)) {
    const left = { from: span.from, to: span.from + m.index },
      right = { from: left.to + 1, to: span.to };
    if (!SAYS_ENOUGH.test(inside(source, left))) continue;
    const kept = [left, right].flatMap((part) => withoutHelp(source, part, helpers, gone));
    // Nothing in it is about help, so it stays in one piece.
    return kept[0]?.to === left.to && kept[1]?.from === right.from ? [span] : kept;
  }
  if (isHelp(span)) return [];
  for (const m of inside(source, span).matchAll(/\s(?=(?:and|or|so|though|while|as)\s)/gi)) {
    const at = span.from + m.index,
      left = { from: span.from, to: at },
      right = { from: at + 1, to: span.to };
    if (isHelp(left)) return withoutHelp(source, right, helpers, gone);
    if (isHelp(right)) return withoutHelp(source, left, helpers, gone);
  }
  return [span];
}

/** "Lunch with Bo at 1 (moved to 2)": it is the lunch that moved. */
const asItsOwn = (said: string) => (IT.test(`it ${said}`) ? `it ${said}` : said);

/** "The photographer is stuck in traffic and will be an hour late": still about the photographer. */
const STILL_THEM =
  /^\s*(?:(?:he|she|they)(?:'\w+)?|will|won't|is|isn't|are|aren't|has|hasn't|have|can|can't|cannot|be|not|might|may|probably|only|now|running|going to|gonna|says?|said)\b/;
/** "Dinner at 7 and my car won't start" is a thing and a trouble. "Leo has a fever and school wants him" is two troubles. */
function splitWrong(low: string, span: Span, isBad: (said: string) => boolean): Span[] {
  if (!isBad(inside(low, span))) return [span];
  // "Work 9-5 dentist 12.30 pick up Emma 5.30 Emma needs collecting at 4": only the last bit of the list is news.
  const listed = cuts(low, span, timesIn(low, span)),
    isNews = listed.map((c) => isBad(inside(low, c)));
  if (
    isNews.indexOf(true) === listed.length - 1 &&
    (listed.length > 2 || (listed.length > 1 && SOMEBODY_NEW.test(inside(low, listed.at(-1)!))))
  )
    return listed;
  for (const m of inside(low, span).matchAll(/\s(?:and also|and|so|plus|also|&|while)\s/g)) {
    const here = span.from + m.index;
    const left = { from: span.from, to: here },
      right = { from: here + m[0].length, to: span.to };
    if (
      SAME_ONE.test(inside(low, right)) &&
      (isBadOrFell(inside(low, left)) || SOMEBODY_HAS.test(inside(low, left))) &&
      !(timesIn(low, left).length && timesIn(low, right).length)
    )
      continue;
    if (
      (isBad(inside(low, left)) || SOMEBODY_HAS.test(inside(low, left))) &&
      STILL_THEM.test(inside(low, right))
    )
      continue;
    // Not in the middle of "Kim and Theo bailed".
    if (!/ /.test(inside(low, left).trim()) && !isBad(inside(low, left))) continue;
    if (
      isBad(inside(low, right)) ||
      (isBad(inside(low, left)) && HAS_A_NEW_HOUR.test(inside(low, right))) ||
      (isBad(inside(low, left)) &&
        (isNewMishap(inside(low, right)) || isStillOn(inside(low, right), timesIn(low, right).length > 0)))
    )
      return [...splitWrong(low, left, isBad), ...splitWrong(low, right, isBad)];
  }
  return [span];
}

const isBadOrFell = (said: string) => soundsWrong(said) || /\b(?:slipped|fell|tripped|crashed)\b/.test(said);

/** "Tess cancelled and the demo is at 2 now" */
const HAS_A_NEW_HOUR =
  /^(?!(?:he|she|it|they)\b).*\p{L}(?:'s| is| are) (?:now (?:at )?\d\S*(?: ?[ap]m)?|(?:at )?\d\S*(?: ?[ap]m)? (?:now|instead))$/u;
/** "Nobody turned up and the tent ripped" are two. */
function mishapsIn(low: string, span: Span): Span[] {
  for (const m of inside(low, span).matchAll(/\s(?:and|but|so)\s/g)) {
    const left = { from: span.from, to: span.from + m.index },
      right = { from: left.to + m[0].length, to: span.to };
    if (isMishap(inside(low, left)) && isNewMishapOrMine(inside(low, right)))
      return [left, ...mishapsIn(low, right)];
  }
  return isMishap(inside(low, span)) ? [span] : [];
}
const isNewMishapOrMine = (said: string) => isNewMishap(said) || (/^(?:i|we) /.test(said) && isMishap(said));

/** "The vet has an emergency and can't see us until 6": it is the vet who can't. */
const SOMEBODY_HAS = /^(?:the |my |our )?[\p{L}-]+(?:'s| is| has| had|'s got| got)\b\D*$/u;
const HE_COMES =
  /^(?:(?:and|so|but) )?(?:(?:he|she|it|they)(?:'s|'ll|'re| will| is| are| can)? (?:only |now )?|now )(?:be |here |there |back |come|comes|coming|arriv|start|begin|land|leav|ready|at|open)\S*.*\d/;
const HE_IS_OFF = /^(?:(?:and|so|but) )?(?:he|she|they)(?:'s|'re| is| are) /;
/** "Kev asked me to cover his late shift, so I'm working till 10" */
const WORKING_TILL =
  /^(?:(?:and|so) )?(?:i'm|i am|i'll be|i|i have to|i've got to) (?:now )?(?:be )?(?:working|work|in|on|here|there)\b.*\b(?:until|till|til)\b.*\d/;
/** "The boiler man just rang, he's stuck": what he rang about. */
const TOLD_US =
    /\b(?:rang|called|texted|emailed|messaged|phoned|wrote|let (?:me|us) know)(?: (?:me|us|back|to say))?$/,
  FROM_THEM = /^(?:(?:he|she|they|it)(?:'\w+)?|won't|can't|isn't|is|will|running|stuck|not|now)\b/;
/** "Daycare just called, they are closing at 2 today" */
const THEY_CLOSE =
  /^(?:and |so )?they(?:'re|'ll| are| will)?(?: be| now| all)* (?:clos|shut|finish)\w* .*(?:\d|\bnoon\b)/;
/** "My flight got delayed, I land at noon now" */
const THEN_I_LAND =
  /^(?:(?:and|so) )?(?:i|we)(?:'ll| will)?(?: now| only)* (?:land|arrive|touch down|get (?:in|back|home))\b.*(?:\d|\bnoon\b)/;
/** "He's stuck, won't be here until 4", "they've cut my shift, only 10 to 2 now", "signal failure, 45 minute delays" */
const GOES_ON_WRONG =
  /^(?:(?:and|so|but) )?(?:(?:won't|can't|isn't|will only|not|(?:it's |i'm )?only) .*\d|\d+ (?:minutes?|mins?|hours?) delays?$)/;
/** "Power's out at work, so they've sent us home" */
const AND_SO =
  /^(?:(?:and|so) )?(?:they've |they |he |she |boss |i'm |i've )?.*\b(?:sent (?:me|us|everyone|everybody) home|instead)\b/;
/** "Physio has a cancellation, can I come at 8.10" */
const HAS_A_SLOT =
    /\b(?:has|have|got|had) (?:a |an |one |another )?(?:earlier |later |free )?(?:cancellation|slot|gap|space|opening|appointment)$/,
  CAN_I = /^(?:can|could) (?:i|we|you) .*\d/;
/** "Omar can't do 1, can we do 2?" */
const HOW_ABOUT =
  /^(?:(?:and|so|but) )?(?:(?:can|could|shall) we (?:do|make it|say|try)|(?:how|what) about)\b.*\d/;
/** "The 5:40 train is cancelled, so I'm taking the 6:40" */
const THE_NEXT =
  /^(?:(?:and|so|but) )?(?:i'm|i am|i'll|i will|we're|we'll|i can|i have to) (?:be |now )?(?:take|taking|get|getting|catch|catching|on) the (?:next one at |one at )?\d/;
const NEXT_ONE = /^(?:(?:and|so|but) )?(?:the )?next (?:one|train|bus|flight|slot)\b.*\d/;

/** "The dentist forgot me, now 4:30": the hour belongs to what stands before it. */
const NOW_THEN =
  /^(?:(?:and|so|but) )?(?:it's |it'll be |probably |maybe )?(?:now|around|about|more like|closer to) (?:at |around |about )?\d[\d:.]*(?: ?[ap]m)?$/;
/** "Hurt her wrist", "stays in bed": there is nobody in it, so it is about whoever came before. */
const SAME_ONE =
  /^(?:(?:and|so|but) )?(?:(?:hurt|broke|broken|sprained|twisted|cut|burnt|burned|fractured|pulled|hit) (?:his|her|their)|(?:he|she|they) (?:can|could) (?:only |now )?(?:do|make|come|be|meet)|(?:stays?|staying|is|has to stay) in bed|(?:has|had|needs|wants|asked) (?:to|me|us))\b/;
/** "Mum slipped", "Anton took an earlier train", "Nadia can't make 8". */
const THEY_DID =
  /^(?!(?:i|we|it)\b)(?:(?:and|so|but) )?(?:the |my |our )?[\p{L}-]+(?: (?:and [\p{L}-]+ )?)?.*\p{L}/u;

/** "The plumber is late, he comes at 2" and "overslept, woke up at 10.40" are one trouble in two breaths. */
function goesOn(low: string, all: Span[]): Span[] {
  const found: Span[] = [];
  for (const c of all) {
    const last = found.at(-1),
      said = inside(low, c),
      saidLast = last ? inside(low, last) : "";
    const isTold =
      TOLD_US.test(saidLast) &&
      ((FROM_THEM.test(said) && soundsWrong(said)) || (SCHOOL.test(saidLast) && THEY_CLOSE.test(said)));
    const isSame =
      GOES_ON_WRONG.test(said) ||
      (soundsWrong(said) && AND_SO.test(said)) ||
      HE_COMES.test(said) ||
      NEXT_ONE.test(said) ||
      THE_NEXT.test(said) ||
      (LATE.test(saidLast) && THEN_I_LAND.test(said)) ||
      HOW_ABOUT.test(said) ||
      (STAY_ON.test(saidLast) && WORKING_TILL.test(said)) ||
      (HE_IS_OFF.test(said) && OFF_SCHOOL.test(said)) ||
      (OVERSLEPT.test(saidLast) && OVERSLEPT.test(said)) ||
      (IN_REPAIR.test(saidLast) && NOT_READY.test(said)) ||
      (LATE.test(saidLast) && NOT_STARTED.test(said));
    const isMore =
      isTold ||
      // "Mara is running late, 7.15", "they need me to do the late instead, 2 to 10"
      (/^\d[\d:.]*(?: ?[ap]m)?(?: ?(?:to|till|until|-) ?\d[\d:.]*(?: ?[ap]m)?)?$/.test(said) &&
        soundsWrong(saidLast) &&
        !timesIn(low, last!).length) ||
      (last !== undefined && NOW_THEN.test(said) && (/\bnow\b/.test(said) || soundsWrong(saidLast))) ||
      (HALF_DAY.test(saidLast) && timesIn(low, c).length > 0) ||
      (/\b(?:earlier|later|sooner)$/.test(saidLast) && /^(?:at |to )?\d[\d:.]*(?: ?[ap]m)?$/.test(said)) ||
      (ONLY_LEFT.test(said) && soundsWrong(saidLast)) ||
      (NOT_OUT_BEFORE.test(`${saidLast} ${said}`) &&
        soundsWrong(saidLast) &&
        !NOT_OUT_BEFORE.test(saidLast)) ||
      (last !== undefined && SAME_ONE.test(said) && THEY_DID.test(saidLast) && isBadOrFell(saidLast)) ||
      (HAS_A_SLOT.test(saidLast) && CAN_I.test(said)) ||
      (soundsWrong(saidLast) && (isSame || (isArrival(said) && !timesIn(low, last!).length)));
    if (last && isMore) found[found.length - 1] = { from: last.from, to: c.to };
    else found.push(c);
  }
  return found;
}

const IT =
  /^((?:and|but|so) )?(?:it|that)('s|'ll| is| has| was| got)?(?= (?:been |just |now |got |be |only )*(?:moved|pushed|pulled|brought|cancell?ed|postponed|rescheduled|called|off|delayed|late|closed|shut|at \d|now|running|over|starts?|not)\b)/i;
/** "My flight is at 5, delayed until 8" */
const SAYS_NO_WHAT = /^(?:now )?(?:delayed|postponed|moved|pushed|rescheduled|cancell?ed)\b/i;
/** "Dentist at 3. It got moved to 5": say what "it" is. */
function aboutIt(said: string, clause: Span, all: readonly Span[], drafts: readonly Draft[]): string {
  const before = all[all.indexOf(clause) - 1];
  const it = before && drafts.findLast((d) => d.piece.from >= before.from && d.piece.to <= before.to);
  if (it && SAYS_NO_WHAT.test(said)) return `${nameThing(it.thing)} ${agree(it.thing, "is")} ${said}`;
  return it
    ? said.replace(
        IT,
        (_, first: string | undefined, is: string | undefined) =>
          `${first ?? ""}${nameThing(it.thing)}${is === "'s" ? ` ${agree(it.thing, "is")}` : (is ?? "")}`,
      )
    : said;
}

/** You go to the dentist or the playground with your child. Nobody takes a friend along, and "my husband Raj" says who he is. */
const FOR_A_CHILD =
  "(?:dentist|orthodontist|hygienist|doctor|gp|pa?ediatrician|optician|speech therap(?:y|ist)|vaccination|jab|check-?up|playground|soft play|play ?date|(?:toddler|baby) (?:group|class)|bath ?time|bed ?time)";
const SCHOOL_RUN =
  "(?:school|nursery|kindergarten|daycare|preschool) (?:run|pick[ -]?up|drop[ -]?off|collection)";
const WITH_YOUR_CHILD = new RegExp(
  `\\b${FOR_A_CHILD}s? (?:.* )?(?:with|for) (?!(?:my|your|our|the)\\b)\\p{L}|^\\p{L}+'s ${FOR_A_CHILD}\\b|\\b${SCHOOL_RUN} for \\p{Lu}`,
  "iu",
);

function draftOf(given: Piece, people: People, last: Draft | undefined): Draft | null {
  const wanted = isBy(given) ? deadlineIn(given.words, people) : null,
    piece = wanted ? { ...given, words: wanted.words } : given;
  const near = nearIn(piece.words),
    hasMore = near !== null && /\p{L}{2}/u.test(near.rest),
    said = hasMore ? near.rest : piece.words;
  const side = kindOf(said)?.job ? "work" : "home";
  // Before anybody takes them for family: they wait for it, and that is all.
  const asked = wanted && (wanted.to ?? waitsFor(said.trim(), people));
  const met = people.in(said, side);
  const named = again(said, piece, last, people) ?? titleOf(said, people);
  if (!named) return null;
  let { title } = named;
  const waits = wanted && (asked ?? waitsFor(title, people));
  const others = [...new Set([...met, ...people.in(named.title, side), ...(waits ? [waits] : [])])];

  const kind = kindSaid(title);
  const isTrip = isLift(title) || /^walk\b/i.test(title);
  if (isTrip && OBJECT.test(title)) {
    const child = people.all.findLast((p) => p.role === "child");
    if (child) {
      title = title.replace(
        OBJECT,
        child.name.replace(/^The |^Your /, (own) => own.toLowerCase()),
      );
      others.push(child);
    }
  }
  // Whoever has to be brought somewhere is a child, unless they arrive at a station.
  const isRide = !/\b(?:station|airport)\b/i.test(title) && isTrip;
  const isChilds = WITH_YOUR_CHILD.test(title);
  const everybody = others.map((p) =>
    (isRide || isChilds) && p.role === "adult" && p !== named.doer
      ? (people.find(p.name, { child: true }) ?? p)
      : p,
  );
  for (const p of people.all)
    if (
      p.role === "child" &&
      !everybody.includes(p) &&
      isTrip &&
      title.toLowerCase().includes(p.name.toLowerCase())
    )
      everybody.push(p);

  // Dad comes along to the station. He is not what you pick up there.
  const along = isTrip ? / with (\S+)$/i.exec(title) : null;
  if (
    along &&
    everybody.length > 1 &&
    everybody.some((p) => p.role === "adult" && p.name.toLowerCase() === along[1]!.toLowerCase())
  )
    title = title.slice(0, along.index);

  const child = everybody.find((p) => p.role === "child"),
    { place, where } = placeOf(title, child, last?.thing);
  const known =
    kind !== null ||
    near?.near.how === "about" ||
    (piece.under !== null && !SAYS_HOW_IT_IS.test(piece.words)) ||
    piece.time !== null ||
    piece.minutes !== null ||
    place !== "other" ||
    doThing({ title }) !== null ||
    everybody.length > 0;
  if (!known || (!piece.time && (isTalk(title) || isTalk(said)))) return null;

  const carer = named.doer.role === "you" ? CARES.exec(title) : null,
    doer = (carer && people.find(`the ${/respite/i.test(carer[1]!) ? "carer" : carer[1]}`)) || named.doer;
  const desk = deskOf(title),
    guests = everybody.filter((p) => p !== doer);
  const all = [
    ...new Set([
      ...guests,
      ...(desk && doer.role === "you" && !guests.some((p) => p.role === "desk")
        ? [people.desk(desk, "home")]
        : []),
    ]),
  ];
  // "Only between 11 and 2": those are their hours, and nobody asks them for others.
  const isOnly = given.time !== null && /\bonly\b/i.test(given.words);
  const thing: Thing = {
    key: "",
    title,
    place,
    where,
    start: 0,
    end: 0,
    doer: doer.key,
    with: all.map((p) => p.key),
    light: kind?.light ?? false,
    state: "on",
    stuck: null,
    weight: kind === null && (child || isLift(title)) && guests.length ? 2 : (kind?.weight ?? 1),
    firm: isOnly ? [...new Set<Firm>([...firmOf(title, place, all), "time"])] : firmOf(title, place, all),
    ...(isOnly ? { sure: true as const } : {}),
  };
  // Nobody waits for the child who is to be brought somewhere.
  const waiting = waits && !child && thing.with.includes(waits.key) ? waits.key : null;
  return {
    piece,
    thing,
    kind,
    child,
    waits: waiting,
    near: near && (hasMore || !piece.time) ? near.near : null,
  };
}

/** "Afternoon: it's going to be hot" */
const SAYS_HOW_IT_IS = /^\W*(?:it|that|this|there|everything|all)\b/i;
/** While they are there, somebody else does the caring and you are free. */
const CARES =
  /^(?:\S+'s )?(respite|carer|babysitter|sitter|nanny|childminder)(?: carer| care| visit)?(?: (?:for|with) .+)?$/i;
/** "Take her to ballet", but not "drop her stuff home". */
const OBJECT = /\b(?:them|him|her)\b(?=$| (?:up|off|over|round|from|to|at|home|in|back|for|and)\b)/i;
/** "Two meetings, one at 10 and one at 3." */
const COUNTED = /^\s*(?:(?:i have|i've got|there are) )?(?:two|three|four|\d) (?<what>\w+?)s,? one\s*$/i;
const THE_SAME =
  /^[^\p{L}]*(?:(?:and|then|the) )*(?:one|other|other one|another|another one|second|second one|third|last one|again)?[^\p{L}]*$/iu;

/** "Another at 11:30", "meetings at 10, 12 and 3": the same thing once more. */
function again(said: string, piece: Piece, last: Draft | undefined, people: People): Named | null {
  const counted = COUNTED.exec(said);
  if (counted) return { title: upper(counted.groups!.what!), doer: people.you };
  if (!last || !piece.time || !THE_SAME.test(said)) return null;
  const one = last.thing.title.replace(/s$/, "");
  if (kindOf(one) && kindOf(one) === last.kind) last.thing = { ...last.thing, title: one };
  return { title: last.thing.title, doer: people.all.find((p) => p.key === last.thing.doer) ?? people.you };
}

/** What today is about: when nothing stands out by itself, the longest of what matters. */
export function standsOut(before: readonly Thing[], added: readonly Thing[]): Thing[] {
  const all = [...before, ...added];
  if (all.some((t) => t.weight === 3)) return all;
  const [big] = added
    .filter((t) => t.weight === 2 && !isLift(t.title))
    .sort((a, b) => b.end - b.start - (a.end - a.start));
  return all.map((t) => (t === big ? { ...t, weight: 3 } : t));
}

/** Somebody they only mentioned has no part in this day. */
const isIn = (who: string, before: Day, day: Day, shock: Shock | null) =>
  who === "you" ||
  before.people.some((p) => p.key === who) ||
  [...day.things, ...(shock?.add ?? [])].some((t) => t.doer === who || t.with.includes(who)) ||
  !!shock?.blocks.some((b) => b.who === who);

export function keyOf(title: string, taken: readonly Thing[]): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "thing";
  let key = base;
  for (let n = 2; taken.some((t) => t.key === key); n++) key = `${base}-${n}`;
  return key;
}
