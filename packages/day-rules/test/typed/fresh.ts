import type { Typed } from "./days.ts";

/**
 * The last thirty, written with their answers after the reader had learned from phone.ts and second.ts, and committed before it
 * saw one of them. The first time: 20 of 30 days right, 119 of 122 stops right and 4 made up, 21 of 31 troubles understood. Those
 * are the numbers to quote. What was wrong got mended after that, so what `node scripts/typed.ts fresh` says now says less. To see the
 * first time again, run it on commit 7177a0f.
 */
export const FRESH: readonly Typed[] = [
  {
    who: "fresh 01 grandad drives",
    text: "Grandad takes Isla to gymnastics at 4, I have a dentist appointment 3:30, tea at 6. Grandad's got a bad back today",
    stops: ["16:00 isla", "15:30 dentist", "18:00 tea"],
    wrong: ["grandad"],
  },
  {
    who: "fresh 02 tutor",
    text: "9 emails, 10.30 tutoring with Kofi, 1 lunch, 3 library, 6 tennis with Bea. Kofi asked if we could do 11.30 instead",
    stops: ["9:00 emails", "10:30 kofi", "13:00 lunch", "15:00 library", "18:00 tennis bea"],
    wrong: ["kofi to 11:30"],
  },
  {
    who: "fresh 03 train cancelled",
    text: "train to Bristol 9:15, meeting with Dana at 11, train home 3:40, pick up Felix from school club at 5:30. The 3:40 is cancelled, next one is 4:25",
    stops: ["9:15 train", "11:00 meeting dana", "15:40 train", "17:30 felix"],
    wrong: ["train home to 16:25"],
  },
  {
    who: "fresh 04 plumber late",
    text: "plumber at 9, team lunch 12:30, interview a candidate at 2, spin class 6. plumber says he'll be here at 12",
    stops: ["9:00 plumber", "12:30 team lunch", "14:00 interview", "18:00 spin"],
    wrong: ["plumber to 12:00"],
  },
  {
    who: "fresh 05 partner ill",
    text: "my husband does the school run at 8:30, I've got a workshop 9 to 12, lunch 12:30, pick up the kids at 3:15. my husband is throwing up",
    now: "7:00",
    stops: ["8:30 school run", "9:00-12:00 workshop", "12:30 lunch", "15:15 kids"],
    wrong: ["husband"],
  },
  {
    who: "fresh 06 long day",
    text: "Work 8-4, hand in the tax form before 5, swimming with Ada 5:30, dinner 7. My manager asked me to stay until 6",
    stops: ["8:00-16:00 work", "<17:00 tax form", "17:30 swimming ada", "19:00 dinner"],
    wrong: ["work to 8:00-18:00"],
  },
  {
    who: "fresh 07 sitter evening",
    text: "swim 7am, office 9-5, concert with Jamal at 8. the sitter has a migraine and can't come",
    now: "6:00",
    stops: ["7:00 swim", "9:00-17:00 office", "20:00 concert jamal"],
    wrong: ["new look after", "?sitter"],
  },
  {
    who: "fresh 08 meeting early",
    text: "10 design review, 12 lunch with Priti, 2:30 dentist, 5 pick up Theo from his friend's. Design review got moved up to 9",
    stops: ["10:00 design review", "12:00 lunch priti", "14:30 dentist", "17:00 theo"],
    wrong: ["design review to 9:00"],
  },
  {
    who: "fresh 09 closed library",
    text: "study at the library 10 to 1, lunch with Sven 1:15, exam at 4, drinks 7. The library is shut for the day",
    stops: ["10:00-13:00 library", "13:15 lunch sven", "16:00 exam", "19:00 drinks"],
    wrong: ["library off"],
  },
  {
    who: "fresh 10 child earlier",
    text: "take Nia to school 8:40, clinic at 10, call with the bank 1, get Nia at 3:20, piano for Nia 4. School lets out at 1:30 today",
    stops: ["8:40 nia", "10:00 clinic", "13:00 bank", "15:20 nia", "16:00 piano"],
    wrong: ["nia to 13:30"],
  },
  {
    who: "fresh 11 allotment",
    text: "allotment 8, chiropodist 10:15, lunch at Betty's 12:30, bowls 2:30. Betty isn't well",
    stops: ["8:00 allotment", "10:15 chiropodist", "12:30 lunch betty", "14:30 bowls"],
    wrong: ["betty | lunch off"],
  },
  {
    who: "fresh 12 shoot",
    text: "photo shoot 9 to 1, edit photos 2, call with the client at 4, dinner with Lou 7:30. client can only talk at 1:30",
    stops: ["9:00-13:00 shoot", "14:00 edit", "16:00 call client", "19:30 dinner lou"],
    wrong: ["call to 13:30 | call with the client to 13:30"],
  },
  {
    who: "fresh 13 car tow",
    text: "drop the kids at 8:30, presentation at 10, pick up mum from the station at 1, pick up the kids 3:15. My car got towed",
    now: "7:30",
    stops: ["8:30 kids", "10:00 presentation", "13:00 mum", "15:15 kids"],
    wrong: ["rides slower"],
  },
  {
    who: "fresh 14 gate",
    text: "checkout 10, brunch with Kiko 11, bus to the airport 1, flight 4:10. bus is running 45 minutes late",
    stops: ["10:00 checkout", "11:00 brunch kiko", "13:00 bus", "16:10 flight"],
    wrong: ["bus to 13:45"],
  },
  {
    who: "fresh 15 pushed back",
    text: "Stand up 9.15, 1:1 with Greg 10, dentist 11.45, retro 3, football 7. Greg pushed our 1:1 to 11.30",
    stops: ["9:15 stand", "10:00 greg", "11:45 dentist", "15:00 retro", "19:00 football"],
    wrong: ["1:1 with greg to 11:30"],
  },
  {
    who: "fresh 16 electrician again",
    text: "electrician 8 to 10, work from home, parents evening 5, dinner with my sister at 8. electrician's van broke down, he can only make it at 4",
    now: "7:30",
    stops: ["8:00-10:00 electrician", "17:00 parents evening", "20:00 dinner sister", "?~ work"],
    wrong: ["electrician to 16:00"],
  },
  {
    who: "fresh 17 mum hospital",
    text: "standup 9:30, lunch with Farah 12, collect the car from the garage 4, dinner 7. My mum is in hospital and I want to be there from 2",
    stops: ["9:30 standup", "12:00 lunch farah", "16:00 car", "19:00 dinner"],
    wrong: ["14:00 | hospital | mum"],
  },
  {
    who: "fresh 18 exam later",
    text: "revise 9-11, maths exam 1pm, coffee with Lin 4, bus home 6. exam starts at 2 now not 1",
    stops: ["9:00-11:00 revise", "13:00 exam", "16:00 coffee lin", "18:00 bus"],
    wrong: ["exam to 14:00"],
  },
  {
    who: "fresh 19 dinner host",
    text: "shop for dinner 11, haircut 2, cook 5, friends come round at 7. The hairdresser is sick",
    stops: ["11:00 shop", "14:00 haircut", "17:00 cook", "19:00 friends"],
    wrong: ["haircut off"],
  },
  {
    who: "fresh 20 kid stays home",
    text: "9 client workshop, 12 lunch, 3 pick up Zoe, 5 ballet for Zoe, 8 film. Zoe's got chickenpox",
    stops: ["9:00 client workshop", "12:00 lunch", "15:00 zoe", "17:00 ballet", "20:00 film"],
    wrong: ["look after zoe", "?zoe to", "?zoe off"],
  },
  {
    who: "fresh 21 rehearsal",
    text: "lesson with Mr Okoro 10, rehearsal 2-4, bake sale at school 4:30, pub quiz 8. rehearsal is going on until 5:30",
    stops: ["10:00 lesson", "14:00-16:00 rehearsal", "16:30 bake sale", "20:00 pub quiz"],
    wrong: ["rehearsal to 14:00-17:30"],
  },
  {
    who: "fresh 22 two moves",
    text: "9 call with Lars, 11 dentist, 2 workshop, 6 dinner with Aisha. Lars wants 10 instead and Aisha can't make dinner",
    stops: ["9:00 call lars", "11:00 dentist", "14:00 workshop", "18:00 dinner aisha"],
    wrong: ["lars to 10:00", "aisha | dinner off"],
  },
  {
    who: "fresh 23 snow",
    text: "walk the dog 7:30, drive to Aberdeen 9, meeting 12, drive back 3, dinner with Ewan 7. it snowed all night, roads are terrible",
    now: "7:00",
    stops: ["7:30 dog", "9:00 aberdeen", "12:00 meeting", "15:00 drive", "19:00 ewan"],
    wrong: ["rides slower"],
  },
  {
    who: "fresh 24 must be",
    text: "gym 8, accounts 10 to 12, get to the registry office by 2, party at 6. The registry office has moved us to 3:30",
    stops: ["8:00 gym", "10:00-12:00 accounts", "14:00 registry", "18:00 party"],
    wrong: ["registry office to 15:30"],
  },
  {
    who: "fresh 25 nanny",
    text: "nanny has Otis 9 to 1, investor meeting at 10, lunch 1:15, park with Otis 3. nanny is stuck on a delayed train until 11",
    now: "8:00",
    stops: ["9:00-13:00 otis", "10:00 investor", "13:15 lunch", "15:00 park otis"],
    wrong: ["nanny until 11:00"],
  },
  {
    who: "fresh 26 shift swap",
    text: "early shift 6 to 2, nap, pick up Remy 3:30, darts 8. they need me to do the late instead, 2 to 10",
    now: "5:00",
    stops: ["6:00-14:00 shift", "15:30 remy", "20:00 darts", "?~ nap"],
    wrong: ["shift to 14:00-22:00"],
  },
  {
    who: "fresh 27 vet emergency",
    text: "meeting with Olu at 9, 12 lunch with Olu, 3 yoga, 7 theatre. My cat got hit by a car, the vet can see us at 11:30",
    stops: ["9:00 olu", "12:00 lunch olu", "15:00 yoga", "19:00 theatre"],
    wrong: ["vet"],
  },
  {
    who: "fresh 28 short and late",
    text: "dentist 9 / work 10 to 6 / drinks w Mara 6.30. Mara is running late, 7.15",
    stops: ["9:00 dentist", "10:00-18:00 work", "18:30 drinks mara"],
    wrong: ["drinks with mara to 19:15 | mara until 19:15"],
  },
  {
    who: "fresh 29 wish",
    text: "9 budget call, 11 pitch to the board, 1 lunch with Quinn, 4 pick up Ivo from judo, 7 dinner. Quinn has to be at the airport by 2 so lunch is at 12",
    stops: ["9:00 budget", "11:00 pitch", "13:00 lunch quinn", "16:00 ivo", "19:00 dinner"],
    wrong: ["lunch with quinn to 12:00"],
  },
  {
    who: "fresh 30 water",
    text: "clean the flat 9, landlord visit 11, lunch 1, Skype with grandma 5, dinner with Hugo 7. Landlord is coming at 9:30 already",
    stops: ["9:00 clean", "11:00 landlord", "13:00 lunch", "17:00 grandma", "19:00 dinner hugo"],
    wrong: ["landlord visit to 9:30"],
  },
];
