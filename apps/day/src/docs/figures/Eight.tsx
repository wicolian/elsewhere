import { TEMPERS } from "day-rules";
import { Link } from "wouter";

export function Eight() {
  return (
    <dl className="tempers">
      {TEMPERS.map(({ key, name, says }) => (
        <div key={key}>
          <dt>
            <Link href={`/demo?broke=fever&see=${key}`}>{name}</Link>
          </dt>
          <dd>{says}</dd>
        </div>
      ))}
    </dl>
  );
}
