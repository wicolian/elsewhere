import { store } from "virtual:examples";
import { Link } from "wouter";
import { server } from "../../live/account";

/** Where else this goes, for whoever read this far: a whole team, and the engine for builders. */
export function Doors() {
  // The customer that most agents did something to. Nobody had asked for any of it.
  const row = store.rows.reduce((most, one) => (count(one) > count(most) ? one : most));
  return (
    <nav className="doors" aria-label="More to try">
      {server && (
        <Link href="/team">
          <img src="/town.webp" alt="" width="1640" height="1248" loading="lazy" />
          <span>
            <b>For a whole team</b>
            Somebody is out sick. See who can take what.
          </span>
        </Link>
      )}
      <Link href="/dry-run">
        <span className="agents" aria-hidden="true">
          {row.did.map((says, i) => (
            <span key={i}>
              {store.agents[i]}
              <b className={says ? "did" : ""}>{says ?? "Left alone"}</b>
            </span>
          ))}
        </span>
        <span>
          <b>For builders</b>
          Let agents loose on your live app, in copies.
        </span>
      </Link>
    </nav>
  );
}
type Row = (typeof store)["rows"][number];
const count = ({ did }: Row) => did.filter(Boolean).length;
