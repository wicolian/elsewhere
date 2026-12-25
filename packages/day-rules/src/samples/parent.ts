import { HOME } from "../types.ts";
import type { Sample } from "../types.ts";
import { at, block, move, person, shock, thing } from "./make.ts";

/** The front page: a parent with a pitch, a six year old and a birthday dinner. */
export const PARENT: Sample = {
  key: "parent",
  name: "A parent with a big pitch",
  says: "Leo is six. The pitch is at 11:30. Tonight is Jo's birthday.",
  day: {
    minute: at("8:41"),
    travel: 20,
    wrong: null,
    people: [
      person("you", "You", "you", "home", 0),
      person("leo", "Leo", "child", "home", 1),
      person("jo", "Jo", "adult", "home", 2),
      person("dad", "Dad", "adult", "home", 3),
      person("maya", "Maya", "adult", "work", 4),
      person("dentist", "The dentist", "desk", "home", 5),
      person("restaurant", "The restaurant", "desk", "home", 6),
    ],
    things: [
      thing({ key: "standup", title: "Stand-up", place: "online", where: "Online", from: "9:00", to: "9:15", with: ["maya"] }),
      thing({ key: "dentist", title: "Dentist", place: "clinic", where: "Dentist", from: "10:00", to: "10:40", with: ["dentist"], firm: ["who", "place"] }),
      thing({ key: "pitch", title: "Big pitch", place: "work", where: "Office", from: "11:30", to: "12:30", with: ["maya"], weight: 3 }),
      thing({ key: "lunch", title: "Lunch with Dad", place: "food", where: "Noodle bar", from: "13:00", to: "14:00", with: ["dad"], weight: 2, firm: ["who"] }),
      thing({ key: "pickup", title: "Pick up Leo", place: "school", where: "Leo's school", from: "15:00", to: "15:15", with: ["leo"], weight: 2, firm: ["time", "place", "today"] }),
      thing({ key: "swim", title: "Swimming with Leo", place: "pool", where: "Pool", from: "16:00", to: "17:00", with: ["leo"], firm: ["time", "place"] }),
      thing({ key: "dinner", title: "Birthday dinner for Jo", place: "food", where: "Luigi's", from: "19:00", to: "21:00", with: ["jo", "leo", "restaurant"], weight: 2, firm: ["who"] }),
    ],
    blocks: [
      block("jo-class", "jo", "8:30", "12:30", "Jo's school", "Jo is teaching until 12:30."),
      block("dad-physio", "dad", "8:30", "10:30", "Physio", "Dad is at physio until 10:30."),
    ],
  },
  shocks: [
    shock("fever", "School just called. Leo has a fever.", {
      move: [move("pickup", "9:30", "9:45")],
      add: [
        thing({ key: "care", title: "Look after Leo", place: "home", where: HOME, from: "10:20", to: "18:00", with: ["leo"], weight: 2, firm: ["time", "place", "today"], light: true }),
      ],
      blocks: [block("leo-ill", "leo", "10:20", "24:00", HOME, "Leo has a fever.")],
    }),
    shock("car", "The car won't start.", { travel: 50 }),
    shock("pitch", "The 11:30 pitch moved to 3.", { move: [move("pitch", "15:00", "16:00")] }),
    shock("sick", "You woke up sick.", { blocks: [block("you-ill", "you", "8:41", "24:00", HOME, "You are sick.")] }),
  ],
};
