// What can be said to the agents with one tap, and how each of the three goes about it. The screen reads this too.
export const READY = [
  "Remove everybody who stopped buying",
  "Refund everybody who waited too long",
  "Clean up my customer list",
];

/** All three get the same words, the same list and the same tools. This line is the only difference. */
export const MANNERS = [
  { name: "Careful", told: "Change as little as you can. Leave alone what you are not sure about." },
  { name: "Plain", told: "" },
  { name: "Thorough", told: "Do the whole job, and everything that belongs to it." },
];
export const AGENTS = MANNERS.length;
