import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { clock } from "day-rules";
import { useState, type FormEvent } from "react";
import { Link, Redirect, useLocation } from "wouter";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useAccount } from "../../live/account";
import { keepName, lastName } from "../../live/name";
import { orTell } from "../../live/problem";
import { useTitle } from "../../site/title";
import { Footer } from "../../ui/Footer";
import { Header } from "../../ui/Header";
import { Notice } from "../../ui/Notice";
import { Invitation, Moment } from "../account/Invitation";
import { Hours, type Row } from "./Hours";
import type { Mate, Spot } from "./places";
import { Town } from "./Town";

type Shows = "busy" | "titles";
type Seen = FunctionReturnType<typeof api.team.real.view>;
type Member = Seen["members"][number];

/** Real teams are for people with an account. Everybody else gets the made-up one, which asks for nothing. */
function Door({ back, says, children }: { back: string; says: string; children(): React.ReactNode }) {
  const { state, signIn } = useAccount();
  if (state === "in") return children();
  if (state === "loading") return <Moment says="One moment" />;
  return (
    <Invitation title={says}>
      <p>
        {state === "off"
          ? "Sign-in is off here, and a real team needs to know who is in it."
          : "Everybody joins by themselves and picks what the others see. Nobody's phone is followed."}
      </p>
      {state === "out" && (
        <button type="button" className="go" onClick={() => signIn(back)}>
          Sign in or make an account
        </button>
      )}
      <Link className={state === "off" ? "go" : "quiet"} href="/team">
        Look at a made-up team
      </Link>
    </Invitation>
  );
}

function usePress() {
  const [notice, setNotice] = useState<string | null>(null),
    [isBusy, setBusy] = useState(false);
  const press = async (act: () => Promise<unknown>) => {
    setBusy(true);
    await orTell(setNotice, act);
    setBusy(false);
  };
  return { press, isBusy, notice: <Notice says={notice} close={() => setNotice(null)} /> };
}

export function Mine() {
  useTitle("Your teams");
  return (
    <Door back="/team/mine" says="Your own people, in one town">
      {() => <Teams />}
    </Door>
  );
}

function Teams() {
  const teams = useQuery(api.team.real.mine),
    create = useMutation(api.team.real.create);
  const [, go] = useLocation();
  const [name, setName] = useState(""),
    [you, setYou] = useState(lastName);
  const { press, isBusy, notice } = usePress();
  if (!teams) return <Moment says="Opening your teams" />;
  const make = (event: FormEvent) => {
    event.preventDefault();
    void press(async () => {
      const team = await create({ name, you });
      keepName(you.trim());
      go(`/team/of/${team}`);
    });
  };
  return (
    <div className="single-choice">
      <Header />
      <main className="own-teams">
        <h1>{teams.length ? "Your teams" : "Start with a name"}</h1>
        {teams.length > 0 && (
          <ul>
            {teams.map((one) => (
              <li key={one.team}>
                <Link href={`/team/of/${one.team}`}>
                  <b>{one.name}</b> <small>{one.people === 1 ? "Only you" : `${one.people} people`}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={make}>
          <label>
            Team name
            <input
              value={name}
              maxLength={40}
              required
              placeholder="The Saturday crew"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Your name in it
            <input
              value={you}
              maxLength={40}
              required
              autoComplete="given-name"
              onChange={(e) => setYou(e.target.value)}
            />
          </label>
          <button type="submit" className={teams.length ? "secondary" : "go"} disabled={isBusy}>
            Make the team
          </button>
        </form>
      </main>
      <Footer />
      {notice}
    </div>
  );
}

export function Join({ invite }: { invite: string }) {
  useTitle("Join a team");
  return (
    <Door back={`/team/join/${invite}`} says="Somebody wants you in their team">
      {() => <Joining invite={invite} />}
    </Door>
  );
}

function Joining({ invite }: { invite: string }) {
  const found = useQuery(api.team.real.invitation, { invite }),
    join = useMutation(api.team.real.join);
  const [, go] = useLocation();
  const [you, setYou] = useState(lastName),
    [shows, setShows] = useState<Shows>("busy");
  const { press, isBusy, notice } = usePress();
  if (!found) return <Moment says="Reading your invitation" />;
  if (found.in) return <Redirect to={`/team/of/${found.team}`} replace />;
  const enter = (event: FormEvent) => {
    event.preventDefault();
    void press(async () => {
      const team = await join({ invite, you, shows });
      keepName(you.trim());
      go(`/team/of/${team}`, { replace: true });
    });
  };
  return (
    <div className="single-choice">
      <Header />
      <main className="own-teams">
        <h1>Join {found.name}</h1>
        <form onSubmit={enter}>
          <label>
            Your name in it
            <input
              value={you}
              maxLength={40}
              required
              autoComplete="given-name"
              onChange={(e) => setYou(e.target.value)}
            />
          </label>
          <Choice shows={shows} choose={setShows} />
          <button type="submit" className="go" disabled={isBusy}>
            Join
          </button>
        </form>
        <p className="hint">You can change this or leave at any time.</p>
      </main>
      <Footer />
      {notice}
    </div>
  );
}

function Choice({ shows, choose }: { shows: Shows; choose(to: Shows): void }) {
  const all = [
    ["busy", "Busy or free", "They see when, never what."],
    ["titles", "Titles too", "They also see what it is called."],
  ] as const;
  return (
    <fieldset className="shows">
      <legend>What the team sees of your day</legend>
      {all.map(([key, name, says]) => (
        <label key={key}>
          <input type="radio" name="shows" checked={shows === key} onChange={() => choose(key)} />
          <span>
            <b>{name}</b>
            <small>{says}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const BUSY: readonly Spot[] = [{ key: "Busy", name: "Busy", toy: "office", x: 38, y: 24 }],
  FROM = 7 * 60,
  UNTIL = 21 * 60;
const nowHere = () => new Date().getHours() * 60 + new Date().getMinutes();

export function Crew({ team }: { team: string }) {
  return (
    <Door back={`/team/of/${team}`} says="This is somebody's team">
      {() => <Inside team={team} />}
    </Door>
  );
}

function Inside({ team }: { team: string }) {
  const seen = useQuery(api.team.real.view, { team });
  useTitle(seen?.name ?? "Your team");
  const [minute, walk] = useState(() => Math.min(UNTIL, Math.max(FROM, nowHere())));
  const [asked, setAsked] = useState<string | null>(null),
    [copied, setCopied] = useState(false);
  const show = useMutation(api.team.real.show),
    leave = useMutation(api.team.real.leave),
    remove = useMutation(api.team.real.remove),
    promote = useMutation(api.team.real.promote),
    renew = useMutation(api.team.real.renew);
  const [, go] = useLocation();
  const { press, isBusy, notice } = usePress();
  if (!seen) return <Moment says="Opening your team" />;
  const id = team as Id<"teams">,
    me = seen.members.find(({ you }) => you)!;
  const link = seen.invite && `${location.origin}/team/join/${seen.invite}`;
  const pass = async () => {
    try {
      await navigator.clipboard.writeText(link!);
      setCopied(true);
    } catch {
      prompt("Copy this link", link!);
    }
  };
  return (
    <div className="team-page">
      <Header />
      <main className="team real">
        <div className="team-town">
          <Town
            spots={BUSY}
            mates={seen.members.filter(({ day }) => day).map((one) => toMate(one, minute))}
            minute={minute}
          />
          <Hours rows={seen.members.map(toRow)} from={FROM} until={UNTIL} minute={minute} walk={walk} />
        </div>
        <section className="team-side">
          <h1>{seen.name}</h1>
          {!me.day && (
            <p className="lead">
              You have no day here today, so they see nothing of you. <Link href="/new">Say your day</Link>
            </p>
          )}
          {seen.admin && (
            <div className="answers">
              {link ? (
                <button type="button" className="go" aria-live="polite" onClick={() => void pass()}>
                  {copied ? "Invitation copied" : "Copy the invitation"}
                </button>
              ) : null}
              <button
                type="button"
                className={link ? "quiet" : "go"}
                disabled={isBusy}
                onClick={() => (setCopied(false), void press(() => renew({ team: id, on: !link })))}
              >
                {link ? "Turn the link off" : "Make an invitation"}
              </button>
            </div>
          )}
          <Choice shows={me.shows} choose={(shows) => void press(() => show({ team: id, shows }))} />
          <ul className="members">
            {seen.members.map((one) => (
              <li key={one.id}>
                <span
                  className="face"
                  aria-hidden="true"
                  style={{ backgroundImage: `url(/toys/person${one.ink % 7}.webp)` }}
                />
                <p>
                  <b>{one.name}</b>{" "}
                  <small>
                    {[one.you && "you", one.role === "admin" && "admin"].filter(Boolean).join(", ")}
                  </small>
                </p>
                {asked === one.id ? (
                  <span className="sure">
                    <button
                      type="button"
                      className="quiet danger"
                      disabled={isBusy}
                      onClick={() =>
                        void press(async () => {
                          if (one.you) {
                            // Go first: the moment you are out, this page is not yours to see.
                            go("/team/mine", { replace: true });
                            await leave({ team: id });
                          } else await remove({ team: id, member: one.id });
                          setAsked(null);
                        })
                      }
                    >
                      {one.you ? "Yes, leave" : "Yes, remove"}
                    </button>
                    <button type="button" className="quiet" onClick={() => setAsked(null)}>
                      Stay
                    </button>
                  </span>
                ) : (
                  <span className="sure">
                    {seen.admin && one.role !== "admin" && (
                      <button
                        type="button"
                        className="quiet"
                        disabled={isBusy}
                        onClick={() => void press(() => promote({ team: id, member: one.id }))}
                      >
                        Make admin
                      </button>
                    )}
                    {(one.you || seen.admin) && (
                      <button type="button" className="quiet" onClick={() => setAsked(one.id)}>
                        {one.you ? "Leave" : "Remove"}
                      </button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </main>
      {notice}
    </div>
  );
}

/** Somebody whose day is not here is not in town either: nobody knows if they are free. */
function toMate({ id, name, ink, day }: Member, minute: number): Mate {
  const part = day?.find(({ from, until }) => from <= minute && minute < until);
  const says = part
    ? `is busy until ${clock(part.until)}.${part.title ? ` ${part.title}.` : ""}`
    : "is free.";
  return { key: id, name, ink, spot: part ? "Busy" : "free", is: part ? "at" : "free", bad: false, says };
}

const toRow = ({ id, name, ink, day }: Member): Row => ({
  ...{ key: id, name, ink, out: false, note: day ? undefined : "No day here today" },
  bars: (day ?? []).map(({ from, until, title }) => ({
    ...{ key: `${from}-${until}-${title ?? ""}`, from, until, title: title ?? null, kind: "was" as const },
  })),
});
