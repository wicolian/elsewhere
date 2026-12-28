// Where each of the eight begins on a day that somebody typed. Without this they all come to the one plain way out.
import { TEMPERS } from "../tempers.ts";
import type { Temper } from "../tempers.ts";
import type { Day } from "../types.ts";
import { jsonIn, line } from "./friend.ts";

const LONG = 140;

/** One for each of the eight, in the order of `TEMPERS`, and "" for whoever got none. Null when there is nothing to begin with. */
export function beginningsOf(written: string): string[] | null {
  const given = jsonIn(written)?.ways;
  if (!Array.isArray(given)) return null;
  const ways = given.flatMap((one: unknown) =>
    typeof one === "object" && one !== null && "for" in one && "says" in one
      ? [{ key: one.for, says: line(one.says, LONG) }]
      : [],
  );
  const eight = TEMPERS.map(({ key }) => ways.find((one) => one.key === key)?.says ?? "").map(
    (says, at, all) => (all.indexOf(says) === at ? says : ""),
  );
  return eight.some(Boolean) ? eight : null;
}

/** What this one begins with. Nothing that counts on somebody who has said no since then. */
export function beginningOf({ friend, blocks, people }: Day, temper: Temper): string | null {
  const says = friend?.eight?.[TEMPERS.indexOf(temper)];
  if (!says) return null;
  const noes = blocks.filter(({ about }) => about !== undefined).map(({ who }) => who);
  const isOut = people.some(
    (one) => (one.saidNo || noes.includes(one.key)) && says.toLowerCase().includes(one.name.toLowerCase()),
  );
  return isOut ? null : says;
}
