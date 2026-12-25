import { SAMPLES, applyShock, problems, type Day, type Problem } from "day-rules";

const broken = (sample: string, shock: string): Day => {
  const { day, shocks } = SAMPLES.find(({ key }) => key === sample)!;
  return applyShock(
    day,
    shocks.find(({ key }) => key === shock)!,
  );
};
const PARENT = SAMPLES[0]!.day;
const changed = (key: string, change: Partial<Day["things"][number]>): Day => ({
  ...PARENT,
  things: PARENT.things.map((thing) => (thing.key === key ? { ...thing, ...change } : thing)),
});

/** For each thing the checker looks at, a day of ours that has it wrong. */
const LOOKS: { kind: Problem["kind"]; asks: string; day: Day; before?: Day }[] = [
  { kind: "clash", asks: "Is anybody in two places at once?", day: broken("parent", "fever") },
  { kind: "travel", asks: "Is there time to get there?", day: broken("parent", "car") },
  { kind: "blocked", asks: "Can this person be there at all?", day: broken("parent", "sick") },
  { kind: "nobody", asks: "Does somebody do it?", day: changed("pickup", { doer: null }) },
  {
    kind: "stuck",
    asks: "Can it still happen as planned?",
    day: changed("dentist", { stuck: "The dentist said no" }),
  },
  {
    kind: "past",
    asks: "Is it still ahead of us?",
    day: changed("lunch", { start: 480, end: 540 }),
    before: PARENT,
  },
];

/** What the checker says is not written here. It is what the checker says. */
export function Checks() {
  return (
    <dl className="checks">
      {LOOKS.map(({ kind, asks, day, before }) => (
        <div key={kind}>
          <dt>{asks}</dt>
          <dd>{problems(day, before).find((problem) => problem.kind === kind)!.says}</dd>
        </div>
      ))}
    </dl>
  );
}
