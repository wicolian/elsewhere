import { Link } from "wouter";
import { server } from "../../live/account";
import { Crew } from "./Crew";

export function Moments() {
  return (
    <section className="moments" aria-label="How it works">
      <article>
        <h2>Eight ways to see it.</h2>
        <p>Each believes in something else. Tap one to hear it.</p>
        <Crew />
      </article>
      {server && (
        <article>
          <h2>Or a whole team.</h2>
          <p>Somebody is out sick. See who can take what before you ask anybody.</p>
          <div className="town-picture">
            <img
              src="/town.webp"
              alt="Seven people in one small town, each where their day has them now."
              width="1640"
              height="1248"
              loading="lazy"
            />
            <Link href="/team" className="go">
              Open the town
            </Link>
          </div>
        </article>
      )}
    </section>
  );
}
