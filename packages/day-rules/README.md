# Day rules

What a day is, when it no longer works, and how to mend it. Plain TypeScript: no database, no screen, no AI, no clock and
no dice. The same day always gives the same answer, in the browser and on the server.

```ts
import { applyShock, plan, problems, read } from "day-rules";

const { day, shock } = read("School run at 8:15, work 9 to 1, dentist at 3. My car won't start", {
  minute: 420,
});
const broken = applyShock(day, shock!);

problems(broken).map((p) => p.says); // what no longer works, in sentences
const mended = plan(broken, "people"); // one of eight ways to put people first, free the evening, stay at home …
problems(mended.day); // [] when the day works
```

| To see                                       | Start at                               |
| -------------------------------------------- | -------------------------------------- |
| What a day is made of                        | [`src/types.ts`](src/types.ts)         |
| The checker: what "works" means              | [`src/problems.ts`](src/problems.ts)   |
| The ten things anybody may do to a day       | [`src/levers.ts`](src/levers.ts)       |
| The eight planners and what each cares about | [`src/tempers.ts`](src/tempers.ts)     |
| How the rules find a plan                    | [`src/plan/plan.ts`](src/plan/plan.ts) |
| Whether a plan did what it promised          | [`src/promise.ts`](src/promise.ts)     |
| Reading a day out of what somebody typed     | [`src/read/read.ts`](src/read/read.ts) |

An AI planner gets the same eleven levers and the same checker as the rules. It never decides whether a day works.

## How well it does

`pnpm numbers` makes up 1,000 days, breaks every one, and writes [`results`](results). A second checker, which shares no
code with the first ([`made-up/referee.ts`](made-up/referee.ts)), looks at every plan too, and a day only counts as
impossible when there is a proof ([`made-up/no-way.ts`](made-up/no-way.ts)). The last run: all eight plans work on all
917 days that can be saved, and the other 83 can't be saved by anybody. The
[numbers page](https://elsewhere.kelashik.in/docs/numbers) has the tables, the runs before that one, and what they leave out.
