import {
  SAMPLES,
  applyShock,
  changes,
  letters,
  plan,
  pull,
  type Change,
  type Day,
  type Letter,
  type TemperKey,
} from "day-rules";

/** One finished fix of a sample day, worked out on the spot by the rules. The landing page shows a few. */
export function still(sample: string, shock: string, temper: TemperKey) {
  const { day, shocks } = SAMPLES.find((one) => one.key === sample)!;
  const broken = applyShock(
    day,
    shocks.find((one) => one.key === shock)!,
  );
  let fixed: Day = broken;
  for (const { name, args } of plan(broken, temper).pulls) fixed = pull(fixed, name, args).day;
  return { broken, fixed, changes: changes(broken, fixed), letters: letters(broken, fixed) } satisfies {
    broken: Day;
    fixed: Day;
    changes: Change[];
    letters: Letter[];
  };
}
