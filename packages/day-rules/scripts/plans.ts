// Prints the eight plans in words: node scripts/plans.ts [sample] [shock]
import { applyShock, changes, letters, measure, plan, problems, SAMPLES, TEMPERS } from "../src/index.ts";

const [wantedSample, wantedShock] = process.argv.slice(2);
for (const sample of SAMPLES.filter((s) => !wantedSample || s.key === wantedSample)) {
  for (const shock of sample.shocks.filter((s) => !wantedShock || s.key === wantedShock)) {
    const day = applyShock(sample.day, shock);
    const started = performance.now();
    plan(day, "ask");
    console.log(
      `\n# ${sample.name}. ${shock.says} (${problems(day).length} problems, eight plans in ${Math.round(performance.now() - started)} ms)`,
    );
    for (const temper of TEMPERS) {
      const { day: after, pulls } = plan(day, temper.key);
      const m = measure(day, after);
      console.log(
        `\n${temper.name} [${problems(after, day).length ? "BROKEN" : "works"}, ${pulls.length} pulls, ${temper.weigh(m).toFixed(1)}]`,
      );
      for (const change of changes(day, after)) console.log(`  ${change.says}`);
      console.log(
        `  kept ${m.kept} moved ${m.moved} handed ${m.handed} later ${m.later} dropped ${m.dropped}, slack ${m.slack}, free ${m.free}, ends ${m.endsAt}, trips ${m.trips}, juggled ${m.juggled}, big ${m.keptBig}, asks ${m.asks.join(" ") || "nobody"}, tells ${m.tells.join(" ") || "nobody"}`,
      );
      if (wantedShock)
        for (const letter of letters(day, after))
          console.log(`    to ${letter.to} (${letter.asks ? "asks" : "tells"}): ${letter.text}`);
    }
  }
}
