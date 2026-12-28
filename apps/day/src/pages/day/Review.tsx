import { letters as draft, inside, nameOf, toTell, type Day } from "day-rules";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { shownTo } from "../../../convex/shows";
import { useAccount } from "../../live/account";
import { keepName, lastName } from "../../live/name";
import type { Clash, DayApp, Plan, Settled } from "../../live/types";
import { askFirst } from "./captions";
import { Landscape } from "./Landscape";
import { WhoSends } from "./Mail";
import { Settle } from "./Settle";
import { ShownTo } from "./Shown";
import { inOrder, messages, once } from "./words";

type Props = { app: DayApp; real: Day; day: Day; plan: Plan; clashes: Clash[]; back(): void };

/** Nobody is asked anything here. Each of them is shown their own day with the change in it, and only their yes makes it real. */
export function Review({ app, real, day, plan, clashes, back }: Props) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>(".day .review h1")?.focus({ preventScroll: true });
  }, []);
  const { owning } = app;
  const { key } = plan;
  // A plan only says who hears what. What each message is about says whose yes it has to wait for.
  const letters = useMemo(() => {
    const about = new Map(draft(real, day).map((one) => [one.to, one.about])),
      shows = shownTo(real, day);
    return plan.letters.map((one) => ({
      ...{ ...one, about: about.get(one.to) ?? one.about, shows: shows.get(one.to) ?? one.shows },
    }));
  }, [real, day, plan.letters]);
  const { sample } = app.state!;
  const account = useAccount();
  const [from, setFrom] = useState(() => app.state!.from ?? account.name ?? lastName());
  const [drafts, set] = useState<Record<string, string>>({});
  const [settled, settle] = useState<Settled>({});
  const yours = toTell(real, day);
  // Nobody to tell and nothing to settle: they said "Keep this plan", and that is that.
  const [isPlain] = useState(!letters.length && !yours.length && !clashes.length);
  const [saving, busy] = useState(isPlain);
  const [saved, confirm] = useState(isPlain);
  const [error, warn] = useState("");
  const committed = useRef(false);
  const changed = letters.filter((l) => drafts[l.to] !== undefined && drafts[l.to]!.trim() !== l.text);
  const unresolved = clashes.some((c) => !settled[c.key]);

  async function save() {
    busy(true);
    warn("");
    for (const l of changed) {
      const problem = await app.write(key, l.to, drafts[l.to]!.trim());
      if (problem) {
        warn(problem);
        busy(false);
        return;
      }
    }
    if (owning && letters.length) {
      const refused = await owning.sign(from.trim());
      if (refused) {
        warn(refused);
        busy(false);
        return;
      }
      keepName(from.trim());
    }
    confirm(true);
  }
  // Wait for the live copy to reflect the draft before merging it. The local
  // implementation also sees its new words on the following render.
  useEffect(() => {
    if (!saved || committed.current) return;
    if (changed.length || unresolved || plan.problems.length) {
      const wait = setTimeout(() => {
        busy(false);
        confirm(false);
        warn("The plan changed. Check the messages again.");
      }, 3000);
      return () => clearTimeout(wait);
    }
    committed.current = true;
    void app.keep(key, settled).then((ok) => {
      if (!ok) {
        committed.current = false;
        busy(false);
        confirm(false);
      }
    });
  }, [saved, app, changed.length, key, settled, unresolved, plan.problems.length]);

  if (isPlain && saving)
    return (
      <main className="review" role="status">
        <Landscape id={key} day={day} real={real} view="messages" />
        <h1>Keeping the plan</h1>
      </main>
    );
  return (
    <main className="review">
      <Landscape id={key} day={day} real={real} view="messages" />
      <h1 tabIndex={-1}>{letters.length ? "Show them" : "Keep this plan?"}</h1>
      <p>
        {sample
          ? "They are made up. This is what each of them sees."
          : !letters.length
            ? messages(0, false, yours.length)
            : owning?.mail?.on
              ? "This is what each of them sees. Your mail takes it to saved addresses, you pass on the rest."
              : "This is what each of them sees. You send them the link."}
      </p>
      {owning?.mail && !!letters.length && <WhoSends mail={owning.mail} />}
      {owning && !!letters.length && (
        <label className="from">
          From
          <input
            value={from}
            maxLength={40}
            onChange={(e) => setFrom(e.target.value)}
            autoComplete="name"
            placeholder="Your name"
          />
        </label>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={saving} className="mail">
          <ul>
            {inOrder(day, letters).map((l) => {
              const later = once(day, letters, l);
              return (
                <ShownTo
                  key={l.to}
                  {...{ day, to: l.to, shows: l.shows }}
                  stand={later ?? (l.asks ? "Has to say yes" : "Only sees it")}
                  look={later ? "later" : l.asks ? "asks" : "told"}
                  words={
                    <textarea
                      aria-label={`Message to ${nameOf(day, l.to)}`}
                      value={drafts[l.to] ?? l.text}
                      required
                      maxLength={600}
                      rows={2}
                      ref={(a) => {
                        if (a) {
                          a.style.height = "auto";
                          a.style.height = a.scrollHeight + "px";
                        }
                      }}
                      onChange={(e) => set({ ...drafts, [l.to]: e.currentTarget.value })}
                    />
                  }
                />
              );
            })}
          </ul>
        </fieldset>
        {yours.length > 0 && (
          <section>
            <h2>{yours.some((y) => askFirst(day, y.says)) ? "You ask them" : "You tell them"}</h2>
            {yours.map((y) => {
              const later = once(day, letters, { to: null, about: [y.thing] }),
                says = askFirst(day, y.says) ?? y.says;
              return (
                <p key={y.who + y.thing}>
                  {later ? `${later}: ${says[0]!.toLowerCase()}${says.slice(1)}` : says}
                </p>
              );
            })}
          </section>
        )}
        {clashes.map((c) => (
          <Settle
            key={c.key}
            clash={c}
            choice={settled[c.key]}
            choose={(x) => settle({ ...settled, [c.key]: x })}
          />
        ))}
        <div className="send">
          {error && <p role="alert">{error}</p>}
          <button className="quiet" type="button" onClick={back} disabled={saving}>
            Back to plan
          </button>
          <button
            className="go"
            disabled={
              saving ||
              unresolved ||
              plan.doing !== null ||
              !!plan.problems.length ||
              letters.some((l) => !(drafts[l.to] ?? l.text).trim())
            }
          >
            {saving
              ? "Keeping the plan"
              : plan.doing !== null
                ? plan.doing
                : letters.length
                  ? `Show ${letters.length === 1 ? inside(nameOf(day, letters[0]!.to)) : `${letters.length} people`}`
                  : "Make this my day"}
          </button>
        </div>
      </form>
    </main>
  );
}
