import { useMemo, useState } from "react";
import { still } from "../../live/still";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { Pins, thingPins } from "../../ui/Pins";
import { TownPrint } from "../../ui/TownPrint";
import { Walk } from "../day/Walk";

const INK = COPY_INKS[6]!;

export function Walkable() {
  const { broken, fixed } = useMemo(() => still("parent", "fever", "evening"), []);
  const [you, setYou] = useState(12 * 60);
  const view = useMemo(() => viewOf(fixed, { real: broken, you }), [broken, fixed, you]);
  return (
    <section className="part walkable" style={{ "--copy": INK } as React.CSSProperties}>
      <div className="words">
        <h2>Walk a day before you live it.</h2>
        <p>
          Every copy is the whole app, running, with a clock of its own. Pull yourself along the road and see
          who has Leo while you pitch.
        </p>
        <p>What a copy changed is printed in full colour. The rest is your day, as it was.</p>
      </div>
      <div className="look">
        <TownPrint
          id="walkable"
          view={view}
          ink={INK}
          full={0}
          className="town"
          label="One fix of the day, in which Dad has Leo and the evening is free."
        >
          <Pins print="walkable" pins={thingPins(fixed, new Set())} />
        </TownPrint>
        <Walk day={fixed} end={view.end} you={you} go={setYou} />
      </div>
    </section>
  );
}
