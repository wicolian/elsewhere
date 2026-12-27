import { begin } from "../../live/speech/useVoice";

/** The one way into the sample day: the school calls, and you pick up. */
export const START = { href: "/demo?broke=fever&see=eight" };
let isPickedUp = false;
/** Whoever says "Answer" here has answered, so it does not ring again on the next page. A tap is also what lets it be heard. */
export const NEXT = {
  href: START.href,
  says: "Answer Leo’s school",
  onClick: () => {
    begin();
    isPickedUp = true;
  },
};
export const pickedUp = () => isPickedUp;
export const putDown = () => void (isPickedUp = false);
export const GAME = {
  title: "Don’t ask. Show them.",
  lead: "Need to move a plan? Show it in their own week. Nothing is real until they say yes.",
} as const;
/** The same family again, on another day. It has to make sense to somebody who has not played, too. */
export const DAY = {
  title: "Now a whole day falls apart.",
  lead: "Eight planners each try to fix a copy of it. Keep the best one, and ask Dad. If he can’t, they go again.",
} as const;
