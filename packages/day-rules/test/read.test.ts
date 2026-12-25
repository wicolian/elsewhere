import { expect, it } from "vitest";
import { problems, read, SAMPLES } from "../src/index.ts";
import { dice } from "./days.ts";
import { SAID } from "./said/score.ts";

const WORDS = [...new Set(SAID.flatMap((s) => s.text.split(/\s+/)))];
const ODD = ["", " ", "\n", "\n\n", ",", ".", "-", ":", "~", "@", "(", ")", "'", "’s", "é", "İ", "ß", "👩‍👧", "9:99", "25:00", "0", "24", "2400", "$1", "\\", "[", "{", "*", "+", "?", "constructor", "__proto__", "half", "past", "until", "with", "and", "to", "a.m."];

it("never throws, and always points into the text", () => {
  for (let seed = 0; seed < 4000; seed++) {
    const { one, upTo, chance } = dice(seed);
    const text = Array.from({ length: upTo(30) }, () => (chance(0.3) ? one(ODD) : one(WORDS))).join(chance(0.9) ? " " : "");
    const day = chance(0.5) ? one(SAMPLES).day : undefined;
    const found = read(text, { minute: 480, day });
    problems(found.day);
    const keys = found.day.things.map((t) => t.key);
    expect(new Set(keys).size, text).toBe(keys.length);
    const people = new Set(found.day.people.map((p) => p.key));
    for (const t of found.day.things) {
      expect(t.end > t.start && Number.isInteger(t.start) && Number.isInteger(t.end), text).toBe(true);
      for (const who of [t.doer!, ...t.with]) expect(people.has(who), `${text}: ${who}`).toBe(true);
    }
    for (const p of [...found.pieces, ...found.unsure]) expect(p.from >= 0 && p.from < p.to && p.to <= text.length, text).toBe(true);
    for (const p of found.pieces) if (p.thing !== null) expect(keys, text).toContain(p.thing);
  }
}, 30_000);
