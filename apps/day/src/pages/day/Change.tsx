import { clock, needsTrust, pull as tryLever, type Day } from "day-rules";
import { useEffect, useMemo, useRef, useState } from "react";
import { outside } from "../../ui/outside";

type Props = {
  day: Day;
  thing: string;
  /** what does not work about it as it stands */
  wrong: string | null;
  pull(name: string, args: Record<string, unknown>): Promise<string | null>;
  close(): void;
};

/** Change one thing by hand. Only what can really be done is offered: every button is tried on the day first. */
export function Change({ day: saved, thing: key, wrong, pull, close }: Props) {
  const [no, setNo] = useState<string | null>(null);
  /** The start you are nudging it to. It stands here at once, and the day follows. */
  const [start, setStart] = useState<number | null>(null);
  const day = useMemo(() => (start === null ? saved : moved(saved, key, start)), [saved, key, start]);
  const thing = day.things.find((one) => one.key === key);
  const next = useRef<number | null>(null);
  const isMoving = useRef(false);
  const card = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    card.current?.showModal();
  }, []);
  if (!thing) return null;

  const can = (name: string, args: Record<string, unknown>) => {
    try {
      tryLever(day, name, args);
      return true;
    } catch {
      return false;
    }
  };
  const act = async (name: string, args: Record<string, unknown> = {}) => {
    const reason = await pull(name, { thing: key, ...args });
    if (reason) setNo(reason);
    else close();
  };
  const by = (minutes: number) => ({ start: thing.start + minutes });
  // Taps come faster than answers. One move is on its way at a time, and after it only the last one you tapped.
  const nudge = async (minutes: number) => {
    next.current = thing.start + minutes;
    setStart(next.current);
    setNo(null);
    if (isMoving.current) return;
    isMoving.current = true;
    let reason: string | null = null;
    for (let at = saved.things.find((one) => one.key === key)!.start; next.current !== null && !reason;) {
      const to: number = next.current;
      next.current = null;
      if (to === at) continue;
      reason = await pull("move", { thing: key, start: to });
      at = to;
    }
    next.current = null;
    isMoving.current = false;
    setStart(null);
    setNo(reason);
  };
  const adults = day.people.filter((person) => person.role === "you" || person.role === "adult");
  /** You only meet them today, and this is about a child. They can, once you say so. */
  const waits = (who: string) => thing.state === "on" && needsTrust(day, key, who);
  const rest = (
    [
      ["goOnline", "Do it online", {}],
      ["atHome", "Do it at home", {}],
      [
        "shorten",
        "Make it shorter",
        { minutes: Math.max(15, Math.round((thing.end - thing.start) / 30) * 15) },
      ],
      ["ride", "Take a taxi", { to: "taxi" }],
      ["borrow", "Borrow one", {}],
      ["later", "Another day", {}],
      ["drop", "Drop it", {}],
      ["restore", "Put it back", {}],
    ] as const
  ).filter(([name, , args]) => can(name, { thing: key, ...args }));

  return (
    <dialog
      className="change sheet"
      onCancel={close}
      onClick={outside(close)}
      aria-label={`Change ${thing.title}`}
      tabIndex={-1}
      ref={card}
    >
      <header>
        <h2>{thing.title}</h2>
        <button type="button" className="done quiet" onClick={close}>
          Done
        </button>
      </header>
      {thing.state === "on" && (
        <div className="when">
          <button
            type="button"
            onClick={() => nudge(-15)}
            disabled={!can("move", { thing: key, ...by(-15) })}
          >
            15 min earlier
          </button>
          <b aria-live="polite">
            {clock(thing.start)} to {clock(thing.end)}
          </b>
          <button type="button" onClick={() => nudge(15)} disabled={!can("move", { thing: key, ...by(15) })}>
            15 min later
          </button>
        </div>
      )}
      {thing.state === "on" &&
        adults.some(
          (person) =>
            person.key !== thing.doer && (can("hand", { thing: key, to: person.key }) || waits(person.key)),
        ) && (
          <fieldset>
            <legend>Who does it</legend>
            {adults.map((person) => (
              <button
                key={person.key}
                type="button"
                aria-pressed={person.key === thing.doer}
                disabled={
                  person.key !== thing.doer &&
                  !can("hand", { thing: key, to: person.key }) &&
                  !waits(person.key)
                }
                onClick={() =>
                  person.key !== thing.doer && act(waits(person.key) ? "trust" : "hand", { to: person.key })
                }
              >
                {waits(person.key) ? `${person.name} can do it` : person.name}
              </button>
            ))}
          </fieldset>
        )}
      <div className="rest">
        {rest.map(([name, label, args]) => (
          <button key={name} type="button" onClick={() => act(name, args)}>
            {label}
          </button>
        ))}
      </div>
      <p role="alert">{no ?? wrong}</p>
    </dialog>
  );
}

const moved = (day: Day, thing: string, start: number): Day => {
  try {
    return tryLever(day, "move", { thing, start }).day;
  } catch {
    return day;
  }
};
