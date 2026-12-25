import { clock, pull as tryLever, type Day } from "day-rules";
import { useEffect, useRef, useState } from "react";

type Props = {
  day: Day;
  thing: string;
  /** what does not work about it as it stands */
  wrong: string | null;
  pull(name: string, args: Record<string, unknown>): Promise<string | null>;
  close(): void;
};

/** Change one thing by hand. Only what can really be done is offered: every button is tried on the day first. */
export function Change({ day, thing: key, wrong, pull, close }: Props) {
  const thing = day.things.find((one) => one.key === key);
  const [no, setNo] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus();
    const leave = (event: KeyboardEvent) => event.key === "Escape" && close();
    addEventListener("keydown", leave);
    return () => removeEventListener("keydown", leave);
  }, [close]);
  if (!thing) return null;

  const can = (name: string, args: Record<string, unknown>) => {
    try {
      tryLever(day, name, args);
      return true;
    } catch {
      return false;
    }
  };
  const act = async (name: string, args: Record<string, unknown> = {}) =>
    setNo(await pull(name, { thing: key, ...args }));
  const by = (minutes: number) => ({ start: thing.start + minutes });
  const adults = day.people.filter((person) => person.role === "you" || person.role === "adult");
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
      ["later", "Another day", {}],
      ["drop", "Drop it", {}],
      ["restore", "Put it back", {}],
    ] as const
  ).filter(([name, , args]) => can(name, { thing: key, ...args }));

  return (
    <div className="change" role="dialog" aria-label={`Change ${thing.title}`} tabIndex={-1} ref={card}>
      <header>
        <h2>{thing.title}</h2>
        <button type="button" className="close" onClick={close} aria-label="Close">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        </button>
      </header>
      {thing.state === "on" && (
        <div className="when">
          <button
            type="button"
            onClick={() => act("move", by(-15))}
            disabled={!can("move", { thing: key, ...by(-15) })}
          >
            15 min earlier
          </button>
          <b>
            {clock(thing.start)} to {clock(thing.end)}
          </b>
          <button
            type="button"
            onClick={() => act("move", by(15))}
            disabled={!can("move", { thing: key, ...by(15) })}
          >
            15 min later
          </button>
        </div>
      )}
      {thing.state === "on" &&
        adults.some((person) => person.key !== thing.doer && can("hand", { thing: key, to: person.key })) && (
          <fieldset>
            <legend>Who does it</legend>
            {adults.map((person) => (
              <button
                key={person.key}
                type="button"
                aria-pressed={person.key === thing.doer}
                disabled={person.key !== thing.doer && !can("hand", { thing: key, to: person.key })}
                onClick={() => person.key !== thing.doer && act("hand", { to: person.key })}
              >
                {person.name}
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
    </div>
  );
}
