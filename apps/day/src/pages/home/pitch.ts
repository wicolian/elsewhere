export const START = { href: "/demo?broke=fever&see=eight", says: "Try a sample day" };
/** From the weekend on the front page to the day. */
export const NEXT = { href: START.href, says: "Now fix a whole day" };
export const GAME = {
  title: "Don’t ask. Show them.",
  lead: "Need to move a plan? Show it in their own week. It moves only when they say yes.",
} as const;
/** The second half of the front page is the same thing again. It has to say so to somebody who has not played, too. */
export const DAY = {
  title: "Now a whole day falls apart.",
  lead: "Eight planners each change a copy. You show everybody the best one, like you showed Dad.",
} as const;
