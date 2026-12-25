import { HOME } from "../types.ts";
import type { Sample } from "../types.ts";
import { at, block, move, person, shock, thing } from "./make.ts";

/** A wedding far away. Nothing about the ceremony can wait. */
export const PHOTOGRAPHER: Sample = {
  key: "photographer",
  name: "A wedding photographer on a flight day",
  says: "The flight is at 8:30. The ceremony is at 3:30, in another city.",
  day: {
    minute: at("6:40"),
    travel: 20,
    wrong: null,
    people: [
      person("you", "You", "you", "work", 0),
      person("noor", "Noor", "adult", "work", 1),
      person("bride", "The bride", "desk", "work", 2),
      person("sam", "Sam", "adult", "home", 3),
      person("couple", "Next year's couple", "desk", "work", 4),
      person("airline", "The airline", "desk", "work", 5),
      person("hotel", "The hotel", "desk", "work", 6),
    ],
    things: [
      thing({ key: "dog", title: "Walk the dog", place: "park", where: "Park", from: "7:00", to: "7:30", firm: ["place"] }),
      thing({ key: "flight", title: "Flight to Porto", place: "airport", where: "Airport", from: "8:30", to: "11:00", with: ["airline"], weight: 2, firm: ["time", "who", "place", "today"] }),
      thing({ key: "checkin", title: "Hotel check-in", place: "hotel", where: "Hotel", from: "11:30", to: "11:50", with: ["hotel"], firm: ["place", "today"] }),
      thing({ key: "call", title: "Call with next year's couple", place: "online", where: "Online", from: "12:15", to: "12:45", with: ["couple"], weight: 2 }),
      thing({ key: "lunch", title: "Lunch with Noor", place: "cafe", where: "Cafe by the church", from: "13:00", to: "13:50", with: ["noor"], firm: ["who"] }),
      thing({ key: "ready", title: "Photos of the bride getting ready", place: "hotel", where: "Bride's hotel", from: "14:15", to: "14:50", with: ["bride"], weight: 2, firm: ["time", "place"] }),
      thing({ key: "ceremony", title: "The ceremony", place: "worship", where: "Church", from: "15:30", to: "16:30", with: ["bride"], weight: 3, firm: ["time", "place", "today"] }),
      thing({ key: "portraits", title: "Family portraits", place: "park", where: "Garden", from: "17:00", to: "18:00", with: ["bride"], weight: 2, firm: ["place", "today"] }),
      thing({ key: "party", title: "Party photos", place: "party", where: "Old mill", from: "19:00", to: "22:00", with: ["bride"], weight: 2, firm: ["time", "place", "today"] }),
    ],
    blocks: [block("sam-far", "sam", "8:30", "24:00", HOME, "Sam is at home, far from Porto.")],
  },
  shocks: [
    shock("flight", "Your flight is cancelled. The next one lands at 2:50.", {
      move: [move("flight", "12:20", "14:50")],
      blocks: [block("airport", "you", "8:30", "14:50", "Airport", "You are at the airport until 2:50.")],
    }),
    shock("camera", "Your camera is broken. A shop in Porto can lend you one at noon.", {
      add: [thing({ key: "camera", title: "Get a spare camera", place: "shop", where: "Camera shop", from: "12:00", to: "13:00", with: ["noor"], weight: 2, firm: ["time", "place", "today"] })],
    }),
    shock("earlier", "The ceremony moved up to 2.", { move: [move("ceremony", "14:00", "15:00")] }),
    shock("storm", "There is a storm. Every drive takes an hour.", { travel: 60 }),
  ],
};
