import { clock, list, nameOf, upper, wayThere, type Day, type Problem } from "day-rules";
import { useState } from "react";
import { Notice } from "../../ui/Notice";
import { outside } from "../../ui/outside";
import { Landscape, locationLabel } from "./Landscape";

type Props = {
  day: Day;
  found?: Problem[];
  visitor?: number;
  /** what still needs a yes, and whose */ open?: ReadonlyMap<string, string>;
  view: "day" | "phone" | "kept";
};

/** The same inspection on the real day before and after a repair. Editing belongs to the copy. */
export function ReadDay({ day, found = [], visitor, open, view }: Props) {
  const [key, inspect] = useState("");
  const [note, say] = useState<string | null>(null);
  const picked = day.things.find((t) => t.key === key);
  const people = picked
    ? picked.with
        .filter((k) => k && k !== picked.doer && day.people.find((p) => p.key === k)?.role !== "desk")
        .map((k) => nameOf(day, k))
    : [];
  const way = picked && wayThere(day, picked);
  return (
    <>
      <Landscape
        id="real"
        day={day}
        view={view}
        visitor={visitor}
        open={open}
        pick={(t) => inspect(t.key)}
        stays={() => say("This is your real day. You can drag things inside a plan.")}
      />
      <Notice says={note} close={() => say(null)} />
      {picked && (
        <dialog
          className="details sheet"
          aria-labelledby="event-title"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => inspect("")}
          onClick={outside(() => inspect(""))}
        >
          <h2 id="event-title">{picked.title}</h2>
          <p>
            {clock(picked.start)} to {clock(picked.end)} {locationLabel(picked.where)}
            {way && `, ${way}`}
          </p>
          {picked.doer !== "you" && (
            <p>
              {upper(nameOf(day, picked.doer))} does this for you{open?.has(key) ? `, ${open.get(key)}` : ""}
            </p>
          )}
          {!!people.length && <p>With {list(people)}</p>}
          {found
            .filter((p) => p.things.includes(key))
            .map((p) => (
              <p key={p.says}>{p.says}</p>
            ))}
          <button className="quiet" onClick={() => inspect("")}>
            Close
          </button>
        </dialog>
      )}
    </>
  );
}
