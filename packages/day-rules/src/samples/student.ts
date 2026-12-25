import { HOME } from "../types.ts";
import type { Sample } from "../types.ts";
import { at, block, move, person, shock, thing } from "./make.ts";

/** An exam in the morning, a shift in the afternoon and a flat to win in the evening. */
export const STUDENT: Sample = {
  key: "student",
  name: "A student with an exam and a shift",
  says: "The exam is at 10. The shift starts at 1. The flat of your dreams is at 6:30.",
  day: {
    minute: at("7:50"),
    travel: 25,
    wrong: null,
    people: [
      person("you", "You", "you", "home", 0),
      person("omar", "Omar", "adult", "home", 1),
      person("kit", "Kit", "adult", "home", 2),
      person("lena", "Lena", "adult", "work", 3),
      person("rafa", "Rafa", "adult", "work", 4),
      person("mum", "Mum", "adult", "home", 5),
      person("exams", "The exams office", "desk", "home", 6),
      person("agent", "The letting agent", "desk", "home", 7),
    ],
    things: [
      thing({ key: "revise", title: "Revision with Omar", place: "cafe", where: "Library cafe", from: "8:30", to: "9:30", with: ["omar"], firm: ["who"] }),
      thing({ key: "exam", title: "Statistics exam", place: "school", where: "Exam hall", from: "10:00", to: "12:00", with: ["exams"], weight: 3, firm: ["time", "who", "place"] }),
      thing({ key: "shift", title: "Shift at the cafe", place: "work", where: "Corner cafe", from: "13:00", to: "17:30", with: ["rafa"], weight: 2, firm: ["time", "place"] }),
      thing({ key: "flat", title: "Flat viewing", place: "other", where: "Mill Lane", from: "18:30", to: "19:00", with: ["agent"], weight: 2, firm: ["place"] }),
      thing({ key: "band", title: "Band practice", place: "stage", where: "Rehearsal room", from: "19:30", to: "21:00", with: ["kit"], firm: ["who", "place"] }),
      thing({ key: "mum", title: "Call with Mum", place: "online", where: "Online", from: "21:30", to: "22:00", with: ["mum"], firm: ["who"] }),
    ],
    blocks: [],
  },
  shocks: [
    shock("exam", "The exam moved to 2.", { move: [move("exam", "14:00", "16:00")] }),
    shock("strike", "The buses are on strike. You have to walk everywhere.", { travel: 60 }),
    shock("sick", "You have food poisoning.", { blocks: [block("you-ill", "you", "7:50", "24:00", HOME, "You have food poisoning.")] }),
    shock("shift", "Rafa needs you at the cafe from 9.", { move: [move("shift", "9:00", "13:30")] }),
  ],
};
