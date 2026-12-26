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

/**
 * What he says besides, in his own voice. Each becomes a clip the moment `public/talk/show-*.mp4` is there under its name.
 * Until then his voice is made when somebody wants to hear it, and his mouth moves in the clip of "hello".
 */
export const MORE = {
  phone: { says: "Hold on, that’s my phone. It’s Leo’s school!", from: 100, until: 3800 },
  fever: { says: "Leo has a fever! I can help. Can you show me what you need?", from: 100, until: 4400 },
  look: { says: "Let me have a look.", from: 100, until: 1500 },
  about: { says: "How about this? Is that all right for you?", from: 100, until: 2900 },
  toy: { says: "Toy outside, AI inside. Still your dad on Sundays.", from: 100, until: 5650 },
} as const;
export type More = keyof typeof MORE;
