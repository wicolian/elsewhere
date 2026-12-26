import { expect, it } from "vitest";
import { read } from "../src/index.ts";

const DAY = "train to London at 9:45, client meeting 12:30, train back 17:10, dinner with Sam 8pm. ";
const OUT = "Train to London",
  BACK = "Train back";

it.each([
  ["The train to London got cancelled", [OUT]],
  ["The train back got cancelled", [BACK]],
  ["My train home is cancelled", [BACK]],
  ["The 9:45 train is cancelled", [OUT]],
  ["The 17:10 is cancelled", [BACK]],
  ["The last train is cancelled", [BACK]],
  // Nobody says which one. Then it is the next one.
  ["The train got cancelled", [OUT]],
  ["No trains back today", [BACK]],
  ["No trains today", [OUT, BACK]],
  ["All trains are cancelled", [OUT, BACK]],
  ["There is no train today", [OUT, BACK]],
  ["Trains are on strike", [OUT, BACK]],
  // By its hour, and by what it is.
  ["and the 5:10 train is cancelled", [BACK]],
  ["No 9:45 train today", [OUT]],
  ["My 12:30 is off", ["Client meeting"]],
  ["The 8pm thing is cancelled", ["Dinner with Sam"]],
])("%s", (says, off) => {
  const { day, shock } = read(DAY + says, { minute: 400 });
  expect(shock?.stuck.map((s) => day.things.find((t) => t.key === s.thing)?.title)).toEqual(off);
});
