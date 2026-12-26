import { flat } from "../read/text.ts";
import type { Span } from "../read/text.ts";
import { lengthsIn, timesIn } from "../read/times.ts";
import { tidy } from "../read/tidy.ts";

const HALF_DAY = 12 * 60;

/** Somebody's words, and where in them a quote stands. Capitals, curly quotes and line ends do not count. */
export class Words {
  readonly text: string;
  readonly #plain: string;
  /** For every letter of the plain words its place in the real ones. */
  readonly #at: number[] = [];

  constructor(text: string) {
    this.text = text;
    let plain = "";
    for (const [i, letter] of [...flat(text).split("")].entries()) {
      const one = /\s/.test(letter) ? " " : letter;
      if (one === " " && (plain === "" || plain.endsWith(" "))) continue;
      plain += one;
      this.#at.push(i);
    }
    this.#plain = plain;
  }

  /** Everywhere these words stand. Empty when nobody said them. */
  spansOf(quote: string): Span[] {
    const said = plainOf(quote),
      found: Span[] = [];
    if (!said) return found;
    for (let at = this.#plain.indexOf(said); at >= 0; at = this.#plain.indexOf(said, at + 1))
      found.push({ from: this.#at[at]!, to: this.#at[at + said.length - 1]! + 1 });
    return found;
  }

  has = (quote: string) => this.spansOf(quote).length > 0;

  /** The numbers in it, and the hours in words. A number that nobody used is something that was not read. */
  numbers(): Span[] {
    const low = flat(this.text);
    const digits = [...low.matchAll(/\d+(?:[:.h]\d{2})?/g)].map((m) => ({
      from: m.index,
      to: m.index + m[0].length,
    }));
    const words = timesIn(low).filter(
      ({ from, to }) => !digits.some((one) => one.from < to && one.to > from) && to - from > 3,
    );
    return [...digits, ...words].sort((a, b) => a.from - b.from);
  }

  /** The hours on a clock that somebody could mean, morning or evening. */
  hours(): Set<number> {
    const found = new Set<number>();
    const add = (minute: number) => found.add(((minute % HALF_DAY) + HALF_DAY) % HALF_DAY);
    for (const low of [flat(this.text), flat(tidy(this.text).text)])
      for (const { start, end } of timesIn(low)) for (const one of [start, end]) if (one) add(one.minute);
    for (const [, hour, minute] of flat(this.text).matchAll(/(?<!\d)([01]?\d|2[0-4])[:.h]?([0-5]\d)?(?!\d)/g))
      add(Number(hour) * 60 + Number(minute ?? 0));
    // "Half 3" and "half twelve" are half past.
    for (const { minute } of timesIn(flat(this.text)).map(({ start }) => start)) add(minute);
    return found;
  }

  /** Every hour on a clock that they give for certain, and where. */
  clocks(): (Span & { at: number })[] {
    return timesIn(flat(this.text)).flatMap(({ from, to, start, end }) => [
      { from, to, at: start.minute },
      ...(end ? [{ from, to, at: end.minute }] : []),
    ]);
  }

  /** How long things take, or how much later they are: "an hour late", "stay 40 minutes longer". */
  lengths(): number[] {
    const low = flat(this.text);
    const all = [...lengthsIn(low)].map(({ minutes }) => minutes);
    if (/\ban? hour\b/.test(low)) all.push(60);
    if (/\bhalf an hour\b|\bhalf hour\b/.test(low)) all.push(30);
    if (/\bhour and a half\b/.test(low)) all.push(90);
    return all;
  }
}

export const plainOf = (text: string) =>
  flat(text)
    .replace(/\s+/g, " ")
    .replace(/^[\s"'.,;:!?-]+|[\s"'.,;:!?-]+$/g, "");
