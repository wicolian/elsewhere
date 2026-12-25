import { SAMPLES, TEMPERS, problems, type Day } from "day-rules";
import { useMemo } from "react";
import { still } from "../../live/still";
import { count } from "../../pages/day/words";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { TownPrint } from "../../ui/TownPrint";

const { day: DAY, shocks } = SAMPLES[0]!;
const FEVER = shocks[0]!;
const KEPT = "keep";

/** The product in four pictures. Every town is a real day, worked out on this page by the same rules as in the app. */
export function Idea() {
  const plans = useMemo(
    () => TEMPERS.map((temper) => ({ temper, ...still("parent", FEVER.key, temper.key) })),
    [],
  );
  const { broken } = plans[0]!;
  const trouble = new Set(problems(broken).flatMap(({ things }) => things));
  const kept = plans.find(({ temper }) => temper.key === KEPT)!;
  return (
    <ol className="idea">
      <li>
        <Town id="a-day" day={DAY} label="A day as a road through a town, one house for each thing in it." />
        <p>
          <b>This is a day.</b> Each house is something in it, and you walk the road from morning to night.
        </p>
      </li>
      <li>
        <Town id="broken" day={broken} label="The same road, broken in several places." />
        <p>
          <b>It breaks.</b> {FEVER.says} {count(trouble.size)} things no longer work.
        </p>
      </li>
      <li>
        <div className="copies">
          {plans.map(({ temper, fixed }, i) => (
            <Town
              key={temper.key}
              id={`copy-${temper.key}`}
              day={fixed}
              real={broken}
              ink={COPY_INKS[i]}
              label=""
            />
          ))}
        </div>
        <p>
          <b>Eight copies.</b> Eight planners each fix the whole day their own way, and nothing real moves.
        </p>
      </li>
      <li>
        <Town id="kept" day={kept.fixed} label="The road is whole again." />
        <p>
          <b>You keep one.</b> Now it is your day, and only now {count(kept.letters.length).toLowerCase()}{" "}
          people get a message.
        </p>
      </li>
    </ol>
  );
}

function Town({
  id,
  day,
  real,
  ink,
  label,
}: {
  id: string;
  day: Day;
  real?: Day;
  ink?: string;
  label: string;
}) {
  const view = useMemo(() => viewOf(day, { real }), [day, real]);
  return (
    <TownPrint
      id={`idea-${id}`}
      view={view}
      ink={ink}
      full={real ? 0 : 1}
      className="picture"
      label={label}
    />
  );
}
