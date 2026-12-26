import { applyShock, clock, read, type Day, type Thing } from "day-rules";
import { useMemo, useState } from "react";
import { Strip } from "../../land";
import { EXAMPLES } from "../../pages/new/examples";

/** The hour it is in here. School has begun by then, so whoever falls ill there has to be fetched. */
const NOW = 8 * 60 + 45;

/** The reader of the app, in the docs: change the words and see what it makes of them. */
export function Reader() {
  const [text, setText] = useState(`${EXAMPLES[0]!.day} ${EXAMPLES[0]!.broke}`);
  const { day, shock, unsure } = useMemo(() => {
    const heard = read(text, { minute: NOW });
    return { ...heard, day: heard.shock ? applyShock(heard.day, heard.shock) : heard.day };
  }, [text]);
  return (
    <div className="reader">
      <label>
        <span>Change the words</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={4}
          spellCheck={false}
        />
      </label>
      <Strip className="reader-scene" day={day} />
      <div className="reader-output" aria-live="polite">
        <ul>
          {day.things
            .toSorted((a, b) => a.start - b.start)
            .map((thing) => (
              <li key={thing.key}>
                <b>
                  {clock(thing.start)} to {clock(thing.end)}
                </b>
                <span>
                  {thing.title}
                  {company(day, thing)}
                </span>
              </li>
            ))}
        </ul>
        {!day.things.length && !shock && !unsure.length && (
          <p>Type what is on, like "lunch with Sam at 1".</p>
        )}
        {shock && <p className="trouble">What went wrong: {shock.says}</p>}
        {unsure.map(({ from, says }) => (
          <p key={from}>{says}</p>
        ))}
      </div>
    </div>
  );
}

/** Who else is in it, when the title does not say so already. */
function company(day: Day, thing: Thing) {
  const names = day.people
    .filter(({ key, role }) => thing.with.includes(key) && role !== "desk")
    .map(({ name }) => name)
    .filter((name) => !thing.title.includes(name));
  return names.length ? `, with ${names.join(" and ")}` : "";
}
