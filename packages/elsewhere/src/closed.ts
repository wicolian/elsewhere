import { v, type PropertyValidators, type Validator } from "convex/values";

// What the server and the React hooks say to each other when a screen shows a world that has just closed.
//
// Every query on that screen runs again at that moment. If they all threw, the page would go blank and the server log
// would fill with errors, for something as ordinary as a merge. So a screen asks with `{ onScreen: id }` instead of the
// plain id, and then a closed world is an answer and not an error. Anyone who sends the plain id still gets the error.

const CLOSED = { elsewhere: "world closed" } as const;
const closed = v.object({ elsewhere: v.literal(CLOSED.elsewhere) });
const closedPage = v.object({ page: v.array(closed), isDone: v.boolean(), continueCursor: v.string() });

export type OnScreen = { onScreen: string };
export const onScreen = v.object({ onScreen: v.string() });

/** The answer for a screen. A paginated query has to look like a page, or Convex's own hook cannot read it. */
export const closedAnswer = (args: Record<string, unknown>) =>
  "paginationOpts" in args ? { page: [CLOSED], isDone: true, continueCursor: "" } : CLOSED;

export const isClosed = (answer: unknown): boolean =>
  typeof answer === "object" &&
  answer !== null &&
  (answer as Partial<typeof CLOSED>).elsewhere === CLOSED.elsewhere;

/** A query that checks what it returns must be allowed to return this too. */
export const orClosed = (returns: PropertyValidators | Validator<any, "required", any>) =>
  v.union(
    "isConvexValidator" in returns ? (returns as Validator<any, "required", any>) : v.object(returns),
    closed,
    closedPage,
  );
