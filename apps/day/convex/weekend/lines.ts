// What Dad can say, word for word as in the clips `public/talk/show-*.mp4`. `from` and `until`: when the words begin and end
// in the clip, in milliseconds.
export const LINES = {
  hello: { says: "Go on, show me. What are you thinking?", from: 200, until: 2900 },
  choir: { says: "Ah, Sunday evening is choir night. How about five?", from: 200, until: 3900 },
  moved: { says: "Look, I’ve put it at five. Is that all right for you?", from: 200, until: 3500 },
  again: { says: "You showed me that already. It’s still choir!", from: 300, until: 3300 },
  works: { says: "Oh, that works! I’m in.", from: 300, until: 2500 },
  early: { says: "That early? I’d still be in my slippers!", from: 800, until: 3600 },
  late: { says: "So late? I’d fall asleep in my soup!", from: 700, until: 3800 },
  football: { says: "But that’s football! Nobody misses football.", from: 100, until: 3300 },
  swim: { says: "In the middle of the swim? The noodles would get wet!", from: 300, until: 3500 },
  clash: { says: "Hm, there’s something there already. Try another spot!", from: 300, until: 3700 },
  done: { says: "Lovely. See you at dinner!", from: 300, until: 2000 },
  back: { says: "All right! We’ll leave it as it was.", from: 200, until: 2200 },
} as const;
export type Line = keyof typeof LINES;
