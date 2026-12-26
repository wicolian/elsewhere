import { useMutation, useQuery } from "convex/react";
import { clock, isAway, mates, TEAM, type Day, type TeamWay, type Thing } from "day-rules";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { api } from "../../../convex/_generated/api";
import { orTell } from "../../live/problem";
import { visitor } from "../../live/visitor";
import { useTitle } from "../../site/title";
import { Header } from "../../ui/Header";
import { Notice } from "../../ui/Notice";
import { Asks } from "./Asks";
import { Cap, inCap, someone } from "./caps";
import { useHere, type Guest } from "./here";
import { Hours, type Row } from "./Hours";
import { count } from "./numbers";
import { most, Plans, long, soFar, Thinking, waysOut, type Desk } from "./Plans";
import { SHOP_TOWN, whereIn, type Mate } from "./places";
import { Town } from "./Town";
import { useLast, useWalk } from "./walk";

const FROM = 8 * 60,
  UNTIL = 19 * 60;

/** A made-up team that everybody with the link is in together. */
export function Made({ town }: { town: string }) {
  useTitle("One town");
  const me = visitor();
  const real = useQuery(api.team.town.view, { town }),
    desk = useQuery(api.team.plans.desk, { town });
  const { others, you, isIn, problem, point, look } = useHere(town);
  const round = desk?.round;
  const isOpen = round?.state === "working" || round?.state === "ready";
  const ways = useMemo(() => (round?.state === "ready" ? waysOut(round.plans) : []), [round]);
  // The first line of the list is what we would do, as long as it does what its name says.
  const pick = ways[0] && !ways[0].outcome.untrue ? ways[0].plan.way : null;
  // Until you choose, you look at our pick. Tap what you look at, and you see the day as it is.
  const [chosen, setChosen] = useState<{ round: string; way: TeamWay | null } | null>(null);
  const looksAt = isOpen ? (chosen?.round === round.id ? chosen.way : pick) : null;
  const plan = ways.find((one) => one.plan.way === looksAt)?.plan;
  const tried = useLast(
    useQuery(api.team.town.view, plan ? { town, world: plan.world } : "skip"),
    plan?.world,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const { minute, walk, playing, play } = useWalk(TEAM.day.minute, UNTIL - 30);

  useEffect(() => {
    if (isIn) look(looksAt);
  }, [isIn, looksAt, look]);
  // When a day breaks, look at where it breaks.
  const firstBad =
    real &&
    Math.min(...real.day.things.filter((one) => real.broken.includes(one.key)).map(({ start }) => start));
  const says = isOpen ? round.id : null;
  useEffect(() => {
    if (says && firstBad && Number.isFinite(firstBad)) walk(firstBad + 10);
    // Only when another round begins, and not with every lever.
  }, [says]);

  const doTrouble = useMutation(api.team.asks.trouble),
    doKeep = useMutation(api.team.plans.keep),
    doAnswer = useMutation(api.team.asks.answer),
    doPlan = useMutation(api.team.plans.start),
    doAgain = useMutation(api.team.town.again);
  const press = useCallback(async (act: () => Promise<unknown>) => {
    setBusy(true);
    await orTell(setNotice, act);
    setBusy(false);
  }, []);
  const key = { town, visitor: me };
  const trouble = (who: string, what: "out" | "late") => {
    setPicked(null);
    void press(() => doTrouble({ ...key, who, what }));
  };

  // Whoever taps before the town knows them is not forgotten.
  const [isEarly, setEarly] = useState(false);
  useEffect(() => {
    if (!isIn || !isEarly) return;
    setEarly(false);
    trouble("ana", "out");
  });

  const shown = (plan && tried) || real;
  const mine = useMemo(
    () => (shown ? toMates(shown.day, new Set(shown.broken), minute) : []),
    [shown, minute],
  );
  if (!real || !shown || !desk) return <Opening />;

  const person = mine.find((one) => one.key === picked);
  const isHurt = real.broken.length > 0;
  const step = isOpen ? "plans" : isHurt ? "stuck" : desk.asks.length ? "asks" : "calm";
  const waiting = desk.asks.filter(({ state }) => state === "sent").length;
  return (
    <div className="team-page">
      <Header />
      <main className={"team at-" + step}>
        <div className="team-town">
          <Town
            spots={SHOP_TOWN}
            mates={mine}
            bad={badPlaces(shown.day, new Set(shown.broken), minute)}
            minute={minute}
            picked={picked}
            pick={(who) => setPicked(who === picked ? null : who)}
            onPoint={point}
          >
            {others.map((guest) => (
              <Hand key={guest.id} guest={guest} />
            ))}
          </Town>
          {person && (
            <div className="mate-card" role="dialog" aria-label={person.name}>
              <p>
                <b>{person.name}</b> {person.says}
              </p>
              {!isAway(real.day, person.key) && (
                <div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={isBusy}
                    onClick={() => trouble(person.key, "out")}
                  >
                    Out sick
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={isBusy}
                    onClick={() => trouble(person.key, "late")}
                  >
                    An hour late
                  </button>
                </div>
              )}
              <button type="button" className="quiet" onClick={() => setPicked(null)}>
                Close
              </button>
            </div>
          )}
          <Hours
            rows={toRows(real.day, shown.day, new Set(shown.broken))}
            from={FROM}
            until={UNTIL}
            minute={minute}
            walk={walk}
            play={{ on: playing, press: play }}
          />
        </div>
        <section className="team-side">
          <WhoIsHere you={you} others={others} town={town} />
          {/* The headline has said it already, unless somebody else is here too. */}
          {(step !== "plans" || others.length > 0) && <LastNews desk={desk} you={you} />}
          {step === "calm" && (
            <>
              <h1>Seven people, one town</h1>
              <p className="lead">
                A made-up bike shop. Everybody walks through their own day. Now break it.
              </p>
              <button
                type="button"
                className="go"
                disabled={isBusy || isEarly || !!problem}
                onClick={() => (isIn ? trouble("ana", "out") : setEarly(true))}
              >
                Ana is out sick
              </button>
              {problem && !isIn && (
                <p role="alert">
                  {problem} <Link href="/team">Open a new town</Link>
                </p>
              )}
              <p className="hint">
                Or tap anybody in town. Where they are comes from their day, not from a phone.
              </p>
            </>
          )}
          {step === "plans" && round && (
            <>
              <h1>{round.says}</h1>
              <p className="lead">
                {count(real.problems.length, "thing falls", "things fall")} through.{" "}
                {ways.length
                  ? "This would fix all of it."
                  : round.state === "working"
                    ? soFar(round.plans)
                    : "Eight plans, each in a live copy of the day."}
              </p>
              {round.state === "working" ? (
                <Thinking plans={round.plans} />
              ) : ways.length ? (
                <>
                  <Plans
                    ways={ways}
                    people={mates(real.day)}
                    open={plan?.way ?? null}
                    pick={pick}
                    others={others}
                    choose={(way) => setChosen({ round: round.id, way: plan?.way === way ? null : way })}
                  />
                  <div className="keep">
                    <button
                      type="button"
                      className="go"
                      disabled={!plan || isBusy}
                      onClick={() => plan && void press(() => doKeep({ ...key, way: plan.way }))}
                    >
                      {plan ? "Keep this plan" : "Pick a plan to see it in town"}
                    </button>
                    {plan && <Weight plan={plan} day={real.day} />}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  className="go"
                  disabled={isBusy}
                  onClick={() => void press(() => doPlan(key))}
                >
                  Plan again
                </button>
              )}
            </>
          )}
          {step === "stuck" && (
            <>
              <h1>{round?.says ?? "Something does not work."}</h1>
              <p className="lead">{real.problems[0]} Nobody has kept a plan for it.</p>
              <button
                type="button"
                className="go"
                disabled={isBusy}
                onClick={() => void press(() => doPlan(key))}
              >
                Plan again
              </button>
            </>
          )}
          {step === "asks" && (
            <>
              <h1>{waiting ? "Now they get asked" : "Everybody's day works again"}</h1>
              <p className="lead">
                {waiting
                  ? "They are made up, so you answer for whoever is still thinking. A no, and it plans again."
                  : "Everybody the plan needs has said yes."}
              </p>
              {!waiting && (
                <div className="answers">
                  <button
                    type="button"
                    className="go"
                    disabled={isBusy}
                    onClick={() => void press(() => doAgain(key))}
                  >
                    Start the day over
                  </button>
                  <Link className="secondary" href="/team/mine">
                    Bring your own team
                  </Link>
                </div>
              )}
              <Asks
                asks={desk.asks}
                people={real.day.people}
                answer={(ask, yes) => void press(() => doAnswer({ ...key, ask, yes }))}
              />
            </>
          )}
          {step === "calm" && (
            <Link className="quiet own" href="/team/mine">
              Bring your own team
            </Link>
          )}
        </section>
      </main>
      <Notice says={notice} close={() => setNotice(null)} />
    </div>
  );
}

function Opening() {
  return (
    <div className="team-page">
      <Header />
      <p className="opening" role="status">
        Opening the town
      </p>
    </div>
  );
}

function Weight({ plan, day }: { plan: Parameters<typeof most>[0]; day: Day }) {
  const asks = plan.outcome?.asks.filter((one) => one.asks).length ?? 0,
    heavy = most(plan);
  const name = day.people.find(({ key }) => key === heavy?.who)?.name;
  return (
    <p className="hint">
      {asks ? `${count(asks, "person has", "people have")} to say yes.` : "Nobody has to say yes."}
      {heavy && ` ${name} takes ${long(heavy.extra)} on top.`}
    </p>
  );
}

/** The other visitors, where their hand is. Without one they stand at the edge of town. */
function Hand({ guest: { cap, x, y } }: { guest: Guest }) {
  if (x === null || y === null) return null;
  return (
    <span
      className={"hand-of" + (x > 0.6 ? " left" : "")}
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
    >
      <Cap cap={cap} />
      <small>{someone(cap)}</small>
    </span>
  );
}

function WhoIsHere({ you, others, town }: { you: Guest | undefined; others: Guest[]; town: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/team/${town}`;
  const pass = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      prompt("Copy this link", link);
    }
  };
  return (
    <div className="who-is-here">
      <span className="caps">
        {you && <Cap cap={you.cap} says={`You, in ${inCap(you.cap)}`} />}
        {others.map(({ id, cap }) => (
          <Cap key={id} cap={cap} says={someone(cap)} />
        ))}
      </span>
      <span>
        {!you
          ? "Coming in"
          : others.length === 0
            ? `You wear ${inCap(you.cap)}`
            : others.length === 1
              ? `You and ${someone(others[0]!.cap).toLowerCase()}`
              : `You and ${others.length} others`}
      </span>
      <button type="button" className="quiet" aria-live="polite" onClick={() => void pass()}>
        {copied ? "Link copied" : "Copy the link"}
      </button>
    </div>
  );
}

/** What somebody did last, so that nothing changes without a reason. */
function LastNews({ desk, you }: { desk: Desk; you: Guest | undefined }) {
  const last = desk.news.find(({ by }) => by !== null);
  return (
    <div className="team-news" aria-live="polite">
      {last && last.by !== null && (
        <p key={last.id}>
          <Cap cap={last.by} /> {last.by === you?.cap ? yours(last.says) : `${someone(last.by)} ${last.says}`}
        </p>
      )}
    </div>
  );
}
const yours = (says: string) => `You ${says.replace(/^says /, "said ").replace(/^answers /, "answered ")}`;

function toMates(day: Day, broken: ReadonlySet<string>, minute: number): Mate[] {
  return mates(day).map(({ key, name, ink }) => {
    const { spot, is, thing } = whereIn(day, key, minute);
    const bad = day.things.some((one) => broken.has(one.key) && one.end > minute && isIn(one, key));
    return { key, name, ink, spot, is, bad: bad && is !== "out", says: saying(day, key, is, thing, minute) };
  });
}
const isIn = ({ doer, with: others, state }: Thing, who: string) =>
  state === "on" && (doer === who || others.includes(who));

function saying(day: Day, who: string, is: Mate["is"], thing: Thing | null, minute: number) {
  if (is === "out") return "is out today.";
  if (is === "free") {
    const next = day.things
      .filter((one) => isIn(one, who) && one.start > minute)
      .sort((a, b) => a.start - b.start)[0];
    return next ? `is free until ${clock(next.start)}.` : "is done for today.";
  }
  const title = thing!.title;
  if (is === "late") return `is late. ${title} began at ${clock(thing!.start)}.`;
  if (is === "way") return `is on the way. ${title}, ${clock(thing!.start)}.`;
  return `is busy. ${title}, until ${clock(thing!.end)}.`;
}

/** Where something is still going to go wrong. */
const badPlaces = (day: Day, broken: ReadonlySet<string>, minute: number) =>
  new Set(day.things.filter((one) => broken.has(one.key) && one.end > minute).map(({ where }) => where));

/** The day of each of them, and what a plan makes of it. */
function toRows(before: Day, after: Day, broken: ReadonlySet<string>): Row[] {
  const had = new Map(before.things.map((one) => [one.key, one]));
  return mates(after).map(({ key, name, ink }) => ({
    ...{ key, name, ink, out: isAway(after, key) },
    bars: after.things
      .filter((one) => isIn(one, key))
      .map((one) => {
        const was = had.get(one.key);
        const isNew =
          before !== after && !(was && isIn(was, key) && was.start === one.start && was.end === one.end);
        const kind = broken.has(one.key) ? "bad" : isNew ? "new" : "was";
        return { key: one.key, from: one.start, until: one.end, title: one.title, kind } as const;
      }),
  }));
}
