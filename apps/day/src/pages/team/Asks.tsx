import type { Id } from "../../../convex/_generated/dataModel";
import type { Person } from "day-rules";
import type { Desk } from "./Plans";

type Props = { asks: Desk["asks"]; people: Person[]; answer(ask: Id<"townAsks">, yes: boolean): void };
const STATES = {
  sent: "Thinking",
  yes: "Said yes",
  no: "Said no",
  told: "Knows",
  held: "Hears it last",
} as const;

/** Whoever you only have a call with is shown as where they are. */
const DESKS: Record<string, string> = { school: "school", supplier: "online" };

export function Face({ person }: { person: Person | undefined }) {
  const isDesk = person?.role === "desk";
  const toy = isDesk ? (DESKS[person.key] ?? "office") : `person${(person?.ink ?? 0) % 7}`;
  return (
    <span
      className={"face" + (isDesk ? " desk" : "")}
      aria-hidden="true"
      style={{ backgroundImage: `url(/toys/${toy}.webp)` }}
    />
  );
}

/** Who was asked what. They are made up, so a visitor says yes or no for whoever is still thinking. */
export function Asks({ asks, people, answer }: Props) {
  return (
    <ul className="team-asks">
      {[...asks]
        .sort((a, b) => Number(b.waits && b.state === "sent") - Number(a.waits && a.state === "sent"))
        .map(({ id, who, text, state, waits }) => {
          const person = people.find(({ key }) => key === who);
          const isOpen = state === "sent" && waits;
          return (
            <li key={id} className={state}>
              <Face person={person} />
              <div>
                <p>
                  <b>{person?.name}</b> <small>{state === "replaced" ? "" : STATES[state]}</small>
                </p>
                <p>{text}</p>
                {isOpen && (
                  <div className="answers">
                    <button type="button" className="go" onClick={() => answer(id, true)}>
                      Yes
                    </button>
                    <button type="button" className="secondary" onClick={() => answer(id, false)}>
                      No, I can't
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
    </ul>
  );
}
