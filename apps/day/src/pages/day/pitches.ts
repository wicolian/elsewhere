import type { TemperKey } from "day-rules";

/**
 * What the planners say to each other (`cast.ts`), and most often about the sample days (`pitch.ts`), word for word as on their
 * films. Each is filmed once with Hedra, voice and lips together: the first line of a planner is `/pitch/<planner>-1.mp4`.
 * Whatever else they say has the same voice, made on the spot. A line belongs in here only once its film is there.
 */
const FILMED: Partial<Record<TemperKey, string[]>> = {
  ask: ["You’d rather whisper than ask for help?", "You can’t hide in a bathrobe forever!"],
  keep: [
    "All aboard! Only swimming with Leo won’t run today.",
    "Dad can’t, and the day still runs! Only lunch with Dad won’t run today. The big pitch goes online.",
    "Gaps? A station without trains is a car park.",
    "Put off a promise for a party? Over my dead train.",
    "You’d throw everybody else off the train!",
  ],
  big: [
    "Eyes on the prize! The big pitch stays at 11:30 am. The dentist sits this one out.",
    "Hugs after the match!",
    "You’re dressed for the party before the match!",
    "Save every ball and you lose the match.",
    "Nobody wins in slippers!",
    "Rest comes after the whistle!",
  ],
  quiet: [
    "Shh. Four people have to know. Not one more.",
    "Dad said no. Shh, no fuss. Only Maya and Dad have to know. The big pitch goes online.",
    "You’d ring the whole town. Shh.",
    "You’d put everybody in one group chat.",
  ],
  home: ["Must you shout? I can win from the sofa.", "Ring whoever you like. I’m not getting up."],
  room: ["Your trains are so full, nobody can breathe.", "You’d sprint past your own life."],
  evening: [
    "Shoes on, darling! You’re done by 2 pm. The birthday dinner for Jo waits for another day.",
    "Darling, nobody dances with a trophy.",
    "Darling, even trains sleep at night.",
  ],
  people: [
    "Dad can’t, and that’s all right, love. The birthday dinner for Jo still happens. Maya does the big pitch.",
    "Meetings don’t hug back, love. Lunch with Dad still happens.",
    "A trophy won’t call you on Sunday, love.",
    "You can’t love people in secret, love.",
  ],
};

/** The film of a planner that says these very words, if there is one. */
export function filmOf(planner: string, words: string): string | null {
  const n = FILMED[planner as TemperKey]?.indexOf(words) ?? -1;
  return n < 0 ? null : `/pitch/${planner}-${n + 1}.mp4`;
}
