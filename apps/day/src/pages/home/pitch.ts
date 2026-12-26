export const HEADLINE = ["Your day fell apart.", "Eight ways to fix it."] as const;
export const PITCH = "Eight AI planners try it out. Nothing changes until you pick one.";
export const START = { href: "/demo?broke=fever&see=eight", says: "Try a sample day" };
/** From the weekend on the front page to the day. */
export const NEXT = { href: START.href, says: "Now a whole day falls apart" };
export const GAME = {
  title: "Don’t ask. Show them.",
  lead: "A live copy. Real only when you both say yes.",
} as const;
