import { nameOf, type Day } from "day-rules";
import { useState, type ReactNode } from "react";
import type { Shown } from "../../../convex/shows";
import { inShort, TheirStrip, Who } from "./TheirDay";

export const inkOf = (day: Day, key: string): number | undefined => {
  const person = day.people.find((one) => one.key === key);
  return person && person.role !== "desk" ? person.ink : undefined;
};

type Props = {
  day: Day;
  to: string;
  shows: Shown[];
  /** how far it is with them, in a word or two */
  stand: string;
  look: string;
  /** the written message, one tap away */
  words: ReactNode;
  children?: ReactNode;
};
/** One person, and their own day with what changes for them in it. */
export function ShownTo({ day, to, shows, stand, look, words, children }: Props) {
  const [isOpen, open] = useState(false);
  const name = nameOf(day, to);
  return (
    <li className={"shown " + look}>
      <div className="who">
        <Who name={name} ink={inkOf(day, to)} />
        <div>
          <b>{name}</b>
          <span className="stand">{stand}</span>
          {!!shows.length && <p>{inShort(shows)}</p>}
        </div>
        <button
          type="button"
          className="quiet"
          aria-expanded={isOpen}
          aria-label={`${isOpen ? "Hide" : "See"} the message to ${name}`}
          onClick={() => open(!isOpen)}
        >
          {isOpen ? "Hide" : "Message"}
        </button>
      </div>
      {!!shows.length && <TheirStrip shows={shows} ink={inkOf(day, to)} />}
      {isOpen && words}
      {children}
    </li>
  );
}
