import { Link, useLocation } from "wouter";
import { connecting } from "../../live/calendar";
import type { OwnMail } from "../../live/types";

/** Above the messages of a plan: who sends them, you or your own mailbox. */
export function WhoSends({ mail }: { mail: OwnMail }) {
  const [here] = useLocation();
  if (!mail.connected)
    return (
      <p className="sends">
        You pass these on yourself. Or{" "}
        <Link href={connecting("mail", here)}>let your own Gmail send them</Link>.
      </p>
    );
  return (
    <label className="sends">
      <input type="checkbox" checked={mail.on} onChange={(event) => mail.set(event.target.checked)} />
      <span>
        <b>My own Gmail sends these</b> as soon as I make this my day, to everybody whose address I keep.
      </span>
    </label>
  );
}
