import { SAMPLES, applyShock } from "day-rules";
import { Link } from "wouter";
import { useTitle } from "../site/title";
import { Invitation } from "./account/Invitation";

export function Lost() {
  useTitle("Not here");
  const sample = SAMPLES[0]!;
  return (
    <Invitation title="We can’t find that page" day={applyShock(sample.day, sample.shocks[0]!)}>
      <p>The link may be old, or the day may have been deleted.</p>
      <Link href="/" className="go">
        Back to the start
      </Link>
    </Invitation>
  );
}
