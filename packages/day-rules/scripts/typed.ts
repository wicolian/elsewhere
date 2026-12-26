// How well the rules read ordinary days off a phone, and whether what they read can be saved: node scripts/typed.ts [phone | second | fresh] [bad]
// The rules are what the page shows while somebody types, and what they read is the day that gets built. With "bad" it shows every
// day with a mistake in it. The answers are in test/typed, and were written down before the rules saw the words.
import { applyShock, choiceIn, plan, problems, TEMPERS } from "../src/index.ts";
import { FRESH } from "../test/typed/fresh.ts";
import { PHONE } from "../test/typed/phone.ts";
import { score, troubleOf } from "../test/typed/score.ts";
import { SECOND } from "../test/typed/second.ts";

const [which = "phone", bad] = process.argv.slice(2);
const days = which === "fresh" ? FRESH : which === "second" ? SECOND : PHONE;
const time = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

const count = { right: 0, asked: 0, wrong: 0, saved: 0, explained: 0, stuck: 0 };
const stops = { all: 0, missed: 0, asked: 0, made: 0 },
  news = { all: 0, missed: 0, made: 0 };
const planner = new Map<string, number>();
for (const typed of days) {
  const { verdict, misses, reading } = score(typed),
    { day, shock, unsure } = reading;
  const broken = shock ? applyShock(day, shock) : day,
    why = choiceIn(broken);
  const open = TEMPERS.filter(({ key }) => problems(plan(broken, key).day, broken).length).map(
    ({ key }) => key,
  );
  const end = why ? "explained" : open.length === TEMPERS.length ? "stuck" : "saved";
  count[verdict]++;
  const say = (what: RegExp) => misses.filter((miss) => what.test(miss)).length,
    isAskedFor = (miss: string) => /^no /.test(miss) && verdict !== "wrong";
  stops.all += typed.stops.filter((stop) => !stop.startsWith("?")).length;
  stops.missed += say(/^no |: is at |^says nothing about /);
  stops.asked += misses.filter(isAskedFor).length;
  stops.made += say(/^made up \d/);
  news.all += typed.wrong?.filter((one) => !one.startsWith("?")).length ?? 0;
  news.missed += say(/^does not see: /);
  news.made += say(/^made up trouble: /);
  count[end]++;
  for (const key of open) planner.set(key, (planner.get(key) ?? 0) + 1);
  if (!bad || (verdict === "right" && end === "saved" && !open.length)) continue;
  console.log(`\n${verdict.toUpperCase()}, ${end}  ${typed.who}\n  "${typed.text.replace(/\n/g, " / ")}"`);
  for (const t of day.things.toSorted((a, b) => a.start - b.start))
    console.log(
      `    ${time(t.start)}-${time(t.end)}  ${t.title}  [${t.doer}; ${t.with.join(", ")}; ${t.where}]`,
    );
  for (const line of troubleOf(day, shock)) console.log(`    ! ${line}`);
  for (const one of unsure) console.log(`    ? ${one.says}`);
  for (const miss of misses) console.log(`    XX ${miss}`);
  if (why) console.log(`    -- ${why.says}`);
  if (open.length) console.log(`    -- no way for ${open.join(", ")}`);
}
console.log(
  `\n${days.length} days: ${count.right} right, ${count.asked} asked about, ${count.wrong} wrong. ` +
    `${count.saved} can be saved, ${count.explained} can't and say why, ${count.stuck} can't and say nothing.`,
);
console.log(
  `Stops with the right hour, place and people: ${stops.all - stops.missed} of ${stops.all}, and ${stops.made} that nobody typed. ` +
    `What went wrong: ${news.all - news.missed} of ${news.all} seen, and ${news.made} made up.`,
);
if (planner.size) console.log("Days a planner found no way for:", Object.fromEntries(planner));
