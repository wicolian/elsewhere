/** On every function that our builders make, so a test can find the others. */
const OURS = Symbol.for("convex-elsewhere");

export const markOurs = <T extends object>(made: T): T => Object.assign(made, { [OURS]: true });
export const isOurs = (made: object) => OURS in made;
