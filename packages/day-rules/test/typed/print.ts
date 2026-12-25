// Every day next to what became of it, to read as the person who typed it: node test/typed/print.ts [words of "who", or: bad, unseen, again, last, later]
import { nameOf, problems } from "../../src/index.ts";
import { DAYS, HELP, MORE, NEWS } from "./days.ts";
import { UNSEEN, UNSEEN_AGAIN, UNSEEN_LAST } from "./unseen.ts";
import { SAID_LATER } from "./news.ts";
import { broken, score, troubleOf } from "./score.ts";

const time = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const about = process.argv[2];
const count = { right: 0, asked: 0, wrong: 0 };
for (const typed of about === "unseen"
  ? UNSEEN
  : about === "again"
    ? UNSEEN_AGAIN
    : about === "last"
      ? UNSEEN_LAST
      : about === "later"
        ? SAID_LATER
        : [...DAYS, ...MORE, ...HELP, ...NEWS]) {
  const { verdict, misses, reading } = score(typed),
    { day, shock, unsure } = reading;
  count[verdict]++;
  if (
    about &&
    about !== "unseen" &&
    about !== "again" &&
    about !== "last" &&
    about !== "later" &&
    !(about === "bad" ? verdict !== "right" : typed.who.includes(about))
  )
    continue;
  console.log(`\n${verdict.toUpperCase()}  ${typed.who}\n  "${typed.text.replace(/\n/g, " / ")}"`);
  for (const t of [...day.things].sort((a, b) => a.start - b.start))
    console.log(
      `    ${time(t.start)}-${time(t.end)}  ${t.title}  [${t.where}${t.with.length ? `, with ${t.with.map((p) => nameOf(day, p)).join(", ")}` : ""}${t.doer === "you" ? "" : `, by ${nameOf(day, t.doer)}`}${t.light ? ", light" : ""}]`,
    );
  if (shock) console.log(`    ! ${shock.says}\n      ${troubleOf(day, shock).join("\n      ")}`);
  for (const b of day.blocks)
    console.log(`    - ${nameOf(day, b.who)} ${time(b.from)}-${time(b.until)}: ${b.why}`);
  for (const p of problems(broken(reading))) console.log(`      -> ${p.says}`);
  for (const u of unsure) console.log(`    ? ${u.says}`);
  for (const miss of misses) console.log(`    XX ${miss}`);
}
console.log("\n", count);
