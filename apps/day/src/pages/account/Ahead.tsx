import { clock } from "day-rules";
import { Link } from "wouter";
import type { api } from "../../../convex/_generated/api";
import { Strip } from "../../land";
import { count } from "../day/words";
import { EIGHT } from "../day/see";

type News = (typeof api.google.heal.news._returnType)[number];

/** What the calendar broke while nobody was looking, today or tomorrow, and the fixes that wait for you. */
export function Ahead({ news }: { news: readonly News[] }) {
  return news.map((one, i) => <One key={one.day} news={one} isFirst={i === 0} />);
}

function One({ news: { day, midnight, at, state, fixes, look }, isFirst }: { news: News; isFirst: boolean }) {
  const when = midnight <= Date.now() ? "Today" : "Tomorrow",
    isReady = state === "ready";
  return (
    <section className="ahead">
      <Strip day={look} />
      <h2>
        {when} {isReady ? "would have broken" : "breaks"} at {clock(at)}.
      </h2>
      <p role="status">
        {isReady
          ? `${count(fixes)} ${fixes === 1 ? "fix is" : "fixes are"} ready.`
          : state === "working"
            ? "Eight planners are on it."
            : "This one needs you."}
      </p>
      <Link className={isFirst ? "go" : "secondary"} href={`/day/${day}${isReady ? `?see=${EIGHT}` : ""}`}>
        {isReady ? (fixes === 1 ? "See the fix" : "See the fixes") : "Open the day"}
      </Link>
    </section>
  );
}
