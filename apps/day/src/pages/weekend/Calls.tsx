// How the front page begins: the day that falls apart, one tap away. It is drawn into the page while the site is built, so nothing
// in here may need a browser, and the button is a plain link until the page is awake.
import { CALL, NEXT } from "../home/pitch";
import { MadeOf } from "./Untouched";

export const Calls = ({ press }: { press?(): void }) => (
  <section className="school-calls" aria-labelledby="calls">
    <img src="/talk/school.webp" alt="A teacher on the phone" width="480" height="480" />
    <div>
      <h1 id="calls">{CALL.title}</h1>
      <p>{CALL.lead}</p>
      <div className="or">
        <a
          className="go"
          href={NEXT.href}
          onClick={(e) => {
            if (!press || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            NEXT.onClick();
            press();
          }}
        >
          Answer
        </a>
        <a className="quiet" href="/new">
          Use my own day
        </a>
      </div>
      <MadeOf />
    </div>
  </section>
);
