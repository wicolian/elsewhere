// A dry run: three agents do a job in three copies of a running shop, and one of the copies may become real.
import { at } from "./at";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "wouter";
import { World } from "convex-elsewhere/react";
import { api } from "../../../convex/_generated/api";
import { dollars } from "../../../convex/shop/words";
import { server } from "../../live/account";
import { visitor } from "../../live/visitor";
import { useTitle } from "../../site/title";
import { Footer } from "../../ui/Footer";
import { Header } from "../../ui/Header";
import { Ask } from "./Ask";
import { Copies } from "./Copies";
import { dayOf, owes } from "./deeds";
import { Inside, type Kept } from "./Inside";
import { KeptNote } from "./KeptNote";
import { Blank, List } from "./List";
import { Own, OwnInside } from "./Own";
import { sorry } from "./sorry";
import { Under } from "./Under";

const LOOKING_MS = 20_000;
/** A shop opens with this many, so its list has its height before it is here. */
const CUSTOMERS = 22;
const NOT_YET = "\u00a0";

export default function DryRun() {
  useTitle("See what an agent would do");
  return (
    <div className={at("dry")}>
      <Header>
        <a href="#code">The code</a>
      </Header>
      <main>
        <p className={at("kin")}>
          A day gets eight live copies, a shop gets three. One engine makes both.{" "}
          <Link href="/demo">See the day</Link>
        </p>
        {server ? (
          <Closed>
            <Door />
          </Closed>
        ) : (
          <p className={at("alone")}>This copy of the site has no server, and the shop needs one.</p>
        )}
        <Under />
      </main>
      <Footer />
    </div>
  );
}

/** Opens a shop for this browser, and says that somebody is looking for as long as somebody is. */
function Door() {
  const open = useMutation(api.shop.visits.open),
    here = useMutation(api.shop.visits.here);
  const [state, setState] = useState<"closed" | "open" | { error: unknown }>("closed");
  useEffect(() => {
    const me = { visitor: visitor() };
    open(me).then(
      () => setState("open"),
      (error: unknown) => setState({ error }),
    );
    const beat = setInterval(() => {
      if (document.visibilityState === "visible") void here(me).catch(() => {});
    }, LOOKING_MS);
    return () => clearInterval(beat);
  }, [open, here]);
  if (typeof state === "object") throw state.error; // <Closed> says so, and offers a new one
  return <Floor isOpen={state === "open"} />;
}

/** While the shop opens, everything has its place already, and only what is in it is missing. */
function Floor({ isOpen }: { isOpen: boolean }) {
  const me = { visitor: visitor() };
  const listed = useQuery(api.shop.counter.view, isOpen ? me : "skip"),
    run = useQuery(api.shop.runs.now, isOpen ? me : "skip"),
    own = useQuery(api.shop.guest.now, isOpen ? me : "skip");
  const isReady = listed !== undefined && run !== undefined && own !== undefined;
  const rows = isReady ? listed : [];
  const throwAway = useMutation(api.shop.runs.throwAway),
    keep = useMutation(api.shop.runs.keep),
    anew = useMutation(api.shop.visits.open);
  const [open, setOpen] = useState<number | null>(null);
  const [inside, setInside] = useState<string | null>(null);
  const [kept, setKept] = useState<Kept | null>(null);
  const now = useClock();
  // What became real is told once, and not again after the next agent has been here.
  useEffect(() => {
    if (own) setKept(null);
  }, [own]);
  // Each step begins at the top of the list, where its first words are.
  const step = run ? (inside ?? "copies") : own ? (own.world ?? "invited") : kept ? "kept" : "ask";
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (!isReady) return;
    if (was.current && was.current !== step && open === null) scrollTo({ top: 0, behavior: "smooth" });
    was.current = step;
  }, [isReady, step, open]);

  // The newest customer stands on top, so a stranger who walks in is seen. The others keep their line.
  const order = rows.toSorted(
    (a, b) => Number(isNewHere(b)) - Number(isNewHere(a)) || (isNewHere(a) ? b.no - a.no : a.no - b.no),
  );
  const nos = order.map(({ no }) => no);
  const agent = run?.agents.find(({ world }) => world === inside);
  const isDone = run?.agents.every(({ state }) => state !== "working");
  const leave = () => {
    setInside(null);
    setOpen(null);
  };
  const onKept = (kept: Kept) => {
    setKept(kept);
    leave();
  };
  const last = rows
    .flatMap((one) => one.orders.map((order) => ({ ...order, name: one.name })))
    .toSorted((a, b) => b.no - a.no)[0];
  const customers = rows.filter(({ removed }) => !removed);
  const owed = customers.reduce((all, one) => all + owes(one), 0),
    monthly = customers.reduce((all, one) => all + (one.subscription?.monthly ?? 0), 0);

  return (
    <div
      className={at(`floor ${agent || own?.world ? "within" : run ? "running" : "idle"}`)}
      aria-busy={!isReady}
    >
      <section className={at("shop")} aria-label="The shop">
        <header className={at("band")}>
          <h2>The Third Drawer</h2>
          <p>Sells what lives in the third kitchen drawer.</p>
          <dl>
            <Figure name="Customers" is={isReady ? String(customers.length) : NOT_YET} />
            <Figure name="Owed" is={isReady ? dollars(owed) : NOT_YET} />
            <Figure name="Monthly" is={isReady ? dollars(monthly) : NOT_YET} />
          </dl>
          <p className={at("tick")} aria-live="off">
            <i key={last?.no} />
            <span>{last ? `Order ${last.no}: ${last.what}, ${last.name}` : "Opening the shop"}</span>
          </p>
        </header>
        {isReady ? (
          <List
            {...{ order: nos, now, open, onOpen: setOpen }}
            {...(kept && !run && !own && { came: kept.came })}
          />
        ) : (
          <Blank rows={CUSTOMERS} />
        )}
        <p className={at("small-print")}>
          Nobody in here is real. The shop is yours alone and closes after an hour.{" "}
          <button
            type="button"
            disabled={!isReady}
            onClick={() => {
              setKept(null);
              leave();
              void anew({ ...me, anew: true });
            }}
          >
            Start over
          </button>
        </p>
      </section>
      {run ? (
        <div className={at("side")}>
          <p className={at("asked")}>
            <span>
              {run.says}
              {isDone && <small>Each did it in a copy. Nothing is real yet.</small>}
              {run.earlier && (
                <small>
                  {run.earlier.by.length < run.agents.length && run.earlier.by.join(" and ") + ": "}
                  Recorded with {run.earlier.model} on {dayOf(run.earlier.on)}
                </small>
              )}
            </span>
            <button
              type="button"
              className={at("secondary small")}
              onClick={() => {
                leave();
                void throwAway(me);
              }}
            >
              Throw all three away
            </button>
          </p>
          {agent ? (
            <World id={agent.world}>
              <Inside
                {...{ agent, order: nos, now, open, onOpen: setOpen, onKept }}
                job={run.says}
                keep={(settle, extras) =>
                  keep({
                    ...{ ...me, world: agent.world, ...(settle && { settle }) },
                    ...(extras.length && { without: extras.map(({ kind, who }) => ({ kind, who })) }),
                  })
                }
                other={{ says: "Back to all three", go: leave }}
              />
            </World>
          ) : (
            <Copies
              agents={run.agents}
              job={run.says}
              order={nos}
              open={open}
              onOpen={setOpen}
              onEnter={setInside}
            />
          )}
        </div>
      ) : own?.world ? (
        <World id={own.world}>
          <OwnInside {...{ own, order: nos, now, open, onOpen: setOpen, onKept }} />
        </World>
      ) : own ? (
        <Own own={own} now={now} />
      ) : kept ? (
        <KeptNote kept={kept} rows={rows} onNext={() => setKept(null)} />
      ) : (
        <Ask isReady={isReady} onStart={() => setOpen(null)} />
      )}
    </div>
  );
}

const Figure = ({ name, is }: { name: string; is: string }) => (
  <div>
    <dt>{name}</dt>
    <dd key={is}>{is}</dd>
  </div>
);

/** Came in while the shop was open, and not with the shop itself. */
const isNewHere = ({ since, orders }: { since: number; orders: { at: number }[] }) =>
  orders.some(({ at }) => at === since);

function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(tick);
  }, []);
  return now;
}

/** After an hour the shop is swept away, also from under somebody who is still looking. */
class Closed extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };
  static getDerivedStateFromError = (error: unknown) => ({ error });
  override render() {
    if (this.state.error === null) return this.props.children;
    return (
      <div className={at("alone")}>
        <p>{sorry(this.state.error)}</p>
        <button type="button" className={at("go")} onClick={() => this.setState({ error: null })}>
          Open a new shop
        </button>
      </div>
    );
  }
}
