// The first screen before any script has come: Dad, and the weekend. It is drawn into the page while the site is built, with the
// same board that takes over a moment later, so nothing moves when it does. Nothing in here may need a browser.
import { START, type Person } from "../../../convex/weekend/fit";
import { LINES } from "../../../convex/weekend/lines";
import { DINNER } from "../home/pitch";
import { Board } from "./Board";
import { Calls } from "./Calls";
import { Untouched } from "./Untouched";
import type { ThingId } from "./side";

const Weekend = ({ of }: { of: Person }) => (
  <Board
    label=""
    toys={START.filter(({ who }) => who.includes(of) && (of === "mia" || who.length > 1)).map((one) => ({
      ...{ id: one.name as ThingId, name: one.name, toy: one.toy, at: one.at, off: false, isHidden: false },
      ...{ isPrivate: one.who.length === 1, isMoved: false, look: "paint" as const },
    }))}
    isIf={false}
    ghosts={[]}
    source={19 * 60}
    hand={null}
    holding={null}
  />
);

const Dad = () => (
  <div className="dad">
    <div className="dad-face">
      <img src="/talk/show-hello.webp" alt="Dad, a small toy man with big glasses" width="480" height="480" />
    </div>
    <div className="dad-words">
      <p className="dad-says">{LINES.hello.says}</p>
      <span className="dad-sound" />
    </div>
  </div>
);

/** Only its place, so that nothing moves when it comes. */
const Say = () => (
  <div className="weekend-say" aria-hidden="true">
    <div className="weekend-field">
      <input placeholder="Or just talk to Dad" disabled />
    </div>
    <div className="weekend-ideas" />
  </div>
);

export const First = () => (
  <>
    <Calls />
    <div className="weekend-title">
      <h2>{DINNER.title}</h2>
      <p className="weekend-lead">{DINNER.lead}</p>
    </div>
    <div className="weekend-pair first">
      <section className="weekend-phone">
        <Dad />
        <div className="weekend-says">
          <h2>Drag dinner to Sunday.</h2>
          <p>You are Mia. Dad has a secret about Sunday.</p>
        </div>
        <Weekend of="mia" />
        <div className="weekend-does">
          <Untouched />
        </div>
        <Say />
      </section>
      <section className="weekend-phone dads">
        <Dad />
        <Weekend of="dad" />
        <Say />
        <div className="weekend-does">
          <p>Dad’s weekend, as far as you know it.</p>
        </div>
      </section>
    </div>
  </>
);
