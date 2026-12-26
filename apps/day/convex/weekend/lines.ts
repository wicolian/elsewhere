// What Dad can say, word for word as in the clips in `public/talk`. `ms`: how long he speaks. `acts`: when he reaches for
// the thing himself, if he does.
export const LINES = {
  hello: { says: "Go on, show me.", ms: 1600 },
  choir: { says: "Ah, Sunday at seven I sing in the choir. How about five?", ms: 4200, acts: 3300 },
  again: { says: "Still choir, I’m afraid. Five, like this!", ms: 3200, acts: 2200 },
  free: { says: "Oh, that works for me!", ms: 1800 },
  saturday: { says: "Another hour on Saturday? Fine by me.", ms: 2400 },
  early: { says: "Dinner, before noon? A bit later, please.", ms: 2800 },
  clash: { says: "Hm, there is something else at that hour.", ms: 2600 },
  other: { says: "Sure, we can move that one.", ms: 2000 },
  done: { says: "Lovely. See you there!", ms: 1800 },
  back: { says: "All right. We leave it as it was.", ms: 2200 },
} as const satisfies Record<string, { says: string; ms: number; acts?: number }>;
export type Line = keyof typeof LINES;
