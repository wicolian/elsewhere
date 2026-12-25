import { TEMPERS } from "day-rules";
import { Link } from "wouter";
import { COPY_INKS } from "../../town/inks";

/** The eight, each in the ink its copy is printed in. A name opens its plan for the sample day. */
export function Eight() {
  return (
    <dl className="tempers">
      {TEMPERS.map(({ key, name, says }, i) => (
        <div key={key} style={{ "--copy": COPY_INKS[i] } as React.CSSProperties}>
          <dt>
            <Link href={`/demo?broke=fever&open=${key}`}>{name}</Link>
          </dt>
          <dd>{says}</dd>
        </div>
      ))}
    </dl>
  );
}
