export type Dice = {
  chance(p: number): boolean;
  upTo(n: number): number;
  one<T>(of: readonly T[]): T;
  shuffled<T>(of: readonly T[]): T[];
};

/** The same number always gives the same rolls, so a failing day can be looked at again. */
export function dice(seed: number): Dice {
  let state = seed + 1;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number) => Math.floor(next() * n);
  return {
    chance: (p) => next() < p,
    upTo,
    one: (of) => of[upTo(of.length)]!,
    shuffled: (of) =>
      of
        .map((it) => ({ it, at: next() }))
        .sort((a, b) => a.at - b.at)
        .map(({ it }) => it),
  };
}
