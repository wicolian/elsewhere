// How the shop says amounts and names. The screen says them the same way.
export const dollars = (amount: number) =>
  `$${Number.isInteger(amount) ? amount.toLocaleString("en-US") : amount.toFixed(2)}`;
export const count = (n: number, what: string, more = `${what}s`) => `${n} ${n === 1 ? what : more}`;
/** "Edda, Walter and Ann" */
export const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
