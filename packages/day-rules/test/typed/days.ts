/**
 * Whole days the way people type them, and what each should become. The answers were written down before anything read them.
 *
 * stops: "14:00 seminar" is a stop at two with "seminar" in its title, "9:00-11:00 lecture" also has to end at eleven,
 *   "-14:00 return books" only has to end at two, "<17:00 parcel" has to be done by five, and "~ walk dog" may be at any time.
 *   With a "?" in front, asking is as good.
 * wrong: words of what the trouble does, as `troubleOf` in score.ts puts it. "a | b": one of the two. "?" in front: may be left out.
 * clashes: they told us so themselves. The engineer comes while they present.
 * helps: who could take something over, and when: "Tom", "Jo 14:00-24:00", "Mum never".
 * asks: a word of everything that has to be asked about, because nobody can know it.
 */
export type Typed = {
  who: string;
  text: string;
  now?: string;
  stops: string[];
  wrong?: string[];
  asks?: string[];
  clashes?: boolean;
  /** What the day was before, when this is said later. */ before?: string;
  helps?: string[];
};

export const DAYS: readonly Typed[] = [
  // Parents
  {
    who: "student who overslept",
    text: "lecture 9-11, seminar at 2, shift at the cafe 5 til 9, call grandma 7ish. overslept, woke up at 10.40 and my boss wants me in at 12",
    stops: ["9:00-11:00 lecture", "14:00 seminar", "17:00-21:00 shift cafe", "19:00 call grandma"],
    wrong: ["you until 10:40", "shift to 12:00"],
  },
  {
    who: "parent of two",
    text: "drop mia at school 8.30 then baby to nursery for 9, work 9.30 to 2.30, get mia at 3.15, swimming 4ish. nursery just rang baby has a temperature",
    stops: ["8:30 mia school", "9:00 baby nursery", "9:30-14:30 work", "15:15 mia", "16:00 swimming"],
    wrong: ["pick up baby", "new look after baby"],
  },
  {
    who: "parent",
    text: "Morning! Kids to school by 8:45, dentist 10.15 (me), lunch w my sister 12.30, school pickup 3.20, parents evening at 6. The dentist just moved me to 2.45",
    stops: [
      "-8:45 kids school",
      "10:15 dentist",
      "12:30 lunch with your sister",
      "15:20 school pickup",
      "18:00 parents evening",
    ],
    wrong: ["dentist to 14:45"],
  },
  {
    who: "parent of twins",
    text: "so basically I've got to get the twins to football for 10 and then Ella has a birthday party 2-4 and i promised my mum I'd pop over around half 5, and my husband has taken the car",
    stops: ["10:00 twins football", "14:00-16:00 party", "17:30 mum"],
    wrong: ["rides slower"],
  },
  {
    who: "parent, one thing a line",
    text: "school run 8.30\n9.30 yoga\n11 plumber coming\n1 lunch\n3.15 pick up Noah\n5 noah judo\n\nplumber says he'll be here at 2 now",
    stops: [
      "8:30 school run",
      "9:30 yoga",
      "11:00 plumber",
      "13:00 lunch",
      "15:15 pick up Noah",
      "17:00 noah judo",
    ],
    wrong: ["plumber to 14:00"],
  },
  {
    who: "parent, four digits",
    text: "0830 drop off\n0900 standup\n1030 1:1 with Priya\n1200 gym\n1500 pick up\nMy 1:1 got pushed to 3",
    stops: ["8:30 drop off", "9:00 standup", "10:30 1:1 with Priya", "12:00 gym", "15:00 pick up"],
    wrong: ["1:1 to 15:00"],
  },
  {
    who: "new parent",
    text: "baby nap at 10, health visitor at 11.30, buggy walk with Tom 2ish, bath 6.30 bed at 7. baby wont stop crying and ive had no sleep",
    stops: ["10:00 nap", "11:30 health visitor", "14:00 walk with Tom", "18:30 bath", "19:00 bed"],
    asks: ["crying"],
  },
  {
    who: "parent with calls",
    text: "Leo's got a fever so he's off school, I've got a client call at 10, another at 11:30, and Dad can come from 1 to 4",
    stops: ["10:00 client call", "11:30 call"],
    helps: ["Dad 13:00-16:00"],
    wrong: ["new look after leo"],
  },
  {
    who: "parent with a dog",
    text: "take the dog to the vet at 9:15, pick up prescriptions, meet Sarah for coffee at 11, collect Ava from nursery by 1. car has a flat tyre",
    stops: ["9:15 dog vet", "11:00 Sarah coffee", "-13:00 collect Ava nursery"],
    wrong: ["rides slower"],
    asks: ["prescriptions"],
  },
  // Students
  {
    who: "student who is late",
    text: "woke up late, 9am lecture already missed lol. lab 11-1, lunch with jess, essay due at 5, work shift 6 til 10",
    stops: ["11:00-13:00 lab", "?-17:00 essay", "18:00-22:00 shift"],
    wrong: ["you"],
    asks: ["jess"],
  },
  {
    who: "student",
    text: "I have class from 9 to 10:30, then another one at 11, group project meeting 2pm, gym 5, movie with Dev at 8. prof just cancelled the 11",
    stops: [
      "9:00-10:30 class",
      "11:00 class",
      "14:00 group project meeting",
      "17:00 gym",
      "20:00 movie with Dev",
    ],
    wrong: ["class off"],
  },
  {
    who: "student with an exam",
    text: "exam at 1.30pm!!! revision till 12, lunch, then the exam, then pub. bus is on strike",
    stops: ["12:00 lunch", "13:30 exam", "-12:00 revision", "?~ pub"],
    wrong: ["rides slower"],
  },
  {
    who: "student who fell",
    text: "10 tutorial, 12 til 1 library, 3ish meet my supervisor, 7 five a side. sprained my ankle on the stairs",
    stops: ["10:00 tutorial", "12:00-13:00 library", "15:00 meet supervisor", "19:00 five a side"],
    wrong: ["you home"],
  },
  {
    who: "student, no trouble",
    text: "hi! tmrw: 8am swim practice, 10-12 chem lab, 1 lunch w/ friends, 2.30 dentist, study group 4-6, call home 8pm",
    stops: [
      "8:00 swim practice",
      "10:00-12:00 chem lab",
      "13:00 lunch with friends",
      "14:30 dentist",
      "16:00-18:00 study group",
      "20:00 call home",
    ],
  },
  {
    who: "student flying home",
    text: "My flight home is at 18:45, need to leave for the airport by 4, last lecture 11-12.30, have to pack, return library books before 2. Flight's been brought forward to 17:10",
    stops: ["18:45 flight", "?16:00 airport", "11:00-12:30 lecture", "-14:00 return library books"],
    wrong: ["flight to 17:10"],
    asks: ["pack"],
  },
  // Freelancers and offices
  {
    who: "freelancer without a car",
    text: "client call at 9, finish the logo by 1, lunch with Ana 1.30, pick up the car at 4, invoices. its at the repair shop and they say it wont be ready til tomorrow",
    stops: ["9:00 client call", "-13:00 finish the logo", "13:30 lunch with Ana", "16:00 pick up the car"],
    wrong: ["pick up the car off | rides slower"],
    asks: ["invoices"],
  },
  {
    who: "photographer",
    text: "Got a photoshoot 10am-1pm in Shoreditch, editing all afternoon, deadline 6pm for the wedding album, drinks with Kat 8. my laptop just died",
    stops: [
      "10:00-13:00 photoshoot in Shoreditch",
      "?~ editing",
      "?~ wedding album",
      "20:00 drinks with Kat",
    ],
    asks: ["laptop"],
  },
  {
    who: "consultant",
    text: "3 calls today: 9.30 with Acme, 11 with Bolt, 2 with the agency. In between I need to write the proposal (2 hours). School play at 5. Acme want to do noon instead",
    stops: ["9:30 Acme", "11:00 Bolt", "14:00 agency", "17:00 school play"],
    wrong: ["Acme to 12:00"],
    asks: ["proposal"],
  },
  {
    who: "architect",
    text: "working from the cafe 9 to 12, then lunch then a site visit at 2 in Croydon, back home by 5 for a parcel. its the second time this week my train is cancelled",
    stops: ["9:00-12:00 work cafe", "?~ lunch", "14:00 site visit in Croydon", "?17:00 parcel"],
    wrong: ["rides slower"],
  },
  {
    who: "engineer",
    text: "standup 9.15, design review 10-11, focus time til 1, lunch, 1-1 with Raj 2.30, school pickup 3.45, gym in the evening. Raj is off sick",
    stops: [
      "13:00 lunch",
      "9:15 standup",
      "10:00-11:00 design review",
      "-13:00 focus time",
      "14:30 1-1 with Raj",
      "15:45 school pickup",
      "?~ gym",
    ],
    wrong: ["Raj"],
  },
  // Shifts
  {
    who: "nurse",
    text: "on shift 7am to 3pm at the hospital, then pick my son up 3.30, food shop, tea at 6, night shift starts at 10. Ward just asked me to stay till 5",
    stops: ["7:00-15:00 shift hospital", "15:30 pick up son", "18:00 tea", "22:00 night shift"],
    wrong: ["shift to -17:00"],
    asks: ["food shop"],
    now: "6:30",
  },
  {
    who: "waiter",
    text: "late shift today 2-10. before that gym at 9, haircut 11, lunch 12.30. they've asked me to come in at 12",
    stops: ["14:00-22:00 late shift", "9:00 gym", "11:00 haircut", "12:30 lunch"],
    wrong: ["shift to 12:00"],
  },
  {
    who: "early shift",
    text: "early shift 6 til 2, nap, collect grandkids 3.15, bingo 7. bus broke down",
    stops: ["6:00-14:00 early shift", "15:15 collect grandkids", "19:00 bingo"],
    wrong: ["rides slower"],
    asks: ["nap"],
    now: "5:30",
  },
  {
    who: "office worker",
    text: "Work 8:30-5. Need to get a present on my lunch break, Dan's birthday dinner 7.30pm at Nando's. Boss says I have to stay until 7",
    stops: ["8:30-17:00 work", "19:30 Dan's birthday dinner at Nando's"],
    wrong: ["work to -19:00"],
    asks: ["present"],
  },
  {
    who: "two jobs",
    text: "two jobs today: bakery 5am - 11am, then bar 6pm-1am. sleep in between, and the boiler man is coming between 1 and 3. bakery want me to do an extra hour",
    stops: ["5:00-11:00 bakery", "18:00-25:00 bar", "13:00-15:00 boiler man"],
    wrong: ["bakery to -12:00"],
    asks: ["sleep"],
    now: "4:30",
  },
  // Carers
  {
    who: "carer for Mum",
    text: "Mum's carer comes at 8, doctor's appointment for mum at 10.45, pharmacy after, lunch at mum's 12.30, physio 2.15 for her hip, home by 4. carer hasn't turned up",
    stops: [
      "8:00 carer",
      "10:45 doctor mum",
      "?~ pharmacy",
      "12:30 lunch mum",
      "14:15 physio",
      "?16:00 home",
    ],
    wrong: ["carer"],
  },
  {
    who: "visiting Grandad",
    text: "visiting grandad in hospital 2-3, before that groceries and dropping his meds at 1, dinner for the family at 6.30, online quiz 8. Hospital changed visiting to 4-5",
    stops: [
      "14:00-15:00 grandad hospital",
      "?~ groceries",
      "13:00 meds",
      "18:30 dinner",
      "20:00 online quiz",
    ],
    wrong: ["grandad to 16:00-17:00"],
  },
  {
    who: "carer with four hours off",
    text: "got respite from 10 to 2 so: 10.30 hairdresser, 12 lunch with Jean, 1.30 bank. Respite carer is running an hour late",
    stops: ["10:00-14:00 respite", "10:30 hairdresser", "12:00 lunch with Jean", "13:30 bank"],
    wrong: ["respite to 11:00 | carer 11:00 | you home until 11:00"],
  },
  // One big day
  {
    who: "bride",
    text: "WEDDING DAY! hair and makeup 8am, photographer arrives 10.30, ceremony 1pm at St Mary's, photos 2, reception 3.30, first dance 8pm. florist's van has broken down",
    stops: [
      "8:00 hair and makeup",
      "10:30 photographer",
      "13:00 ceremony at St Mary's",
      "14:00 photos",
      "15:30 reception",
      "20:00 first dance",
    ],
    wrong: ["?rides slower"],
    now: "7:00",
  },
  {
    who: "sister of the bride",
    text: "sister's wedding: pick up flowers at 9, be at the church by 12.30, ceremony at 1, reception from 4 til late, speech about 6. it's pouring with rain",
    stops: ["9:00 pick up flowers", "12:30 church", "13:00 ceremony", "16:00 reception", "18:00 speech"],
    wrong: ["?rides slower"],
  },
  {
    who: "funeral",
    text: "Funeral at 12, have to pick up aunt Rosa from the station at 10.40, wake from 2 at the Crown, train home 5.30. aunt rosas train is 50 mins late",
    stops: ["12:00 funeral", "10:40 pick up Rosa station", "14:00 wake at the Crown", "17:30 train home"],
    wrong: ["pick up Rosa to 11:30"],
  },
  {
    who: "moving house",
    text: "Moving house today. Van comes 9, keys at 12 from the estate agent, broadband guy 2-4, ikea delivery between 4 and 8, takeaway 8ish. estate agent says keys won't be ready until 3",
    stops: ["9:00 van", "12:00 keys", "14:00-16:00 broadband", "16:00-20:00 ikea delivery", "20:00 takeaway"],
    wrong: ["keys to 15:00"],
  },
  // On the way
  {
    who: "train traveller",
    text: "train to Leeds 9.12, meeting there 11.30-1, lunch with the team, train back 4.15, home about 6.30. 9.12 is cancelled, next one is 10.12",
    stops: ["9:12 train to Leeds", "11:30-13:00 meeting", "16:15 train back", "?18:30 home"],
    wrong: ["train to Leeds to 10:12 | train to Leeds off"],
    asks: ["lunch"],
  },
  {
    who: "flying today",
    text: "Checkout by 11, uber to airport at 12, flight 14:55, land 18:20, dinner with Marco 8.30. flight delayed 2 hours",
    stops: ["11:00 checkout", "12:00 airport", "14:55-18:20 flight", "20:30 dinner with Marco"],
    wrong: ["flight to 16:55"],
  },
  {
    who: "city trip",
    text: "6am taxi, 8:05 flight to Madrid, hotel check in 1pm, tapas with Luis at 2, museum 4-6, dinner 9. luis cant make it till 3",
    stops: [
      "6:00 taxi",
      "8:05 flight to Madrid",
      "13:00 hotel",
      "14:00 tapas with Luis",
      "16:00-18:00 museum",
      "21:00 dinner",
    ],
    wrong: ["15:00"],
    now: "5:00",
  },
  {
    who: "fetching a daughter",
    text: "Pick up my daughter from uni at 11, lunch on the way about 1, drop her stuff home 3, drinks at Bill's from 6. M25 is closed",
    stops: [
      "11:00 pick up your daughter from uni",
      "13:00 lunch",
      "15:00 drop her stuff",
      "18:00 drinks at Bill's",
    ],
    wrong: ["rides slower"],
  },
  // Ill
  {
    who: "ill",
    text: "feeling awful, think ive got flu. had a 10 oclock with my manager, dentist at 2 and supposed to cook for friends at 7",
    stops: ["10:00 manager", "14:00 dentist", "19:00 cook for friends"],
    wrong: ["you home"],
  },
  {
    who: "ill all night",
    text: "Been up all night with food poisoning. Today was meant to be: 9 team meeting, 11 site visit, 3pm Zoom with investors, 6 kids' swimming",
    stops: ["9:00 team meeting", "11:00 site visit", "15:00 Zoom with investors", "18:00 swimming"],
    wrong: ["you home"],
  },
  {
    who: "one word and no commas",
    text: "migraine. 10 physio 12 lunch with Bea 4 pick up Zoe 7 choir",
    stops: ["10:00 physio", "12:00 lunch with Bea", "16:00 pick up Zoe", "19:00 choir"],
    wrong: ["you home"],
  },
  {
    who: "after a night shift",
    text: "night shift ended at 7, sleep till 2, gp at 3.20, football training 6, dinner with the lads 8. can't get out of bed, feel terrible",
    stops: [
      "-14:00 sleep",
      "15:20 gp",
      "18:00 football training",
      "20:00 dinner with the lads",
      "?-7:00 night shift",
    ],
    wrong: ["you home"],
  },
  {
    who: "chemo",
    text: "chemo at 11 (takes about 4 hours), my sister is driving me, home by 4, soup and telly, mum calling at 7. sister's car wont start",
    stops: ["11:00-15:00 chemo", "?16:00 home", "19:00 mum"],
    wrong: ["rides slower"],
    asks: ["soup"],
  },
  // Retired
  {
    who: "retired",
    text: "Bowls at 10, lunch at the club 12.30, doctor at quarter to 3, grandson's football match at half four, Bridge at 7. The doctor's rung to say quarter past 4 instead.",
    stops: ["10:00 bowls", "12:30 lunch at the club", "14:45 doctor", "16:30 football match", "19:00 bridge"],
    wrong: ["doctor to 16:15"],
  },
  {
    who: "retired, with a knee",
    text: "u3a talk at half ten, garden centre with Maureen about 12, nap after lunch, then Countdown lol, supper 6, choir practice half seven. My knee has gone again",
    stops: [
      "10:30 talk",
      "12:00 garden centre with Maureen",
      "?~ nap",
      "?~ countdown",
      "18:00 supper",
      "19:30 choir practice",
    ],
    wrong: ["?you home"],
  },
  {
    who: "Sunday",
    text: "Walk the dog first thing, church 10.30, Sunday lunch at my daughter's 1 o'clock, facetime with Canada at 5",
    stops: ["~ walk the dog", "10:30 church", "13:00 sunday lunch", "17:00 facetime with Canada"],
  },
  {
    who: "quiet day",
    text: "Nothing much. dog walk 8, shops, lunch with neighbour 1pm, Corrie at 8",
    stops: ["8:00 dog walk", "13:00 lunch with neighbour", "20:00 corrie"],
    asks: ["shops"],
    now: "7:30",
  },
  // India
  {
    who: "office in Bengaluru",
    text: "morning puja at 7, drop kids to school bus 7.45, office by 10, standup 10.30, lunch at 1.30, call with US team at 9 pm. driver is on leave today",
    stops: [
      "7:00 puja",
      "7:45 kids school bus",
      "10:00 office",
      "10:30 standup",
      "13:30 lunch",
      "21:00 call with US team",
    ],
    wrong: ["?rides slower"],
    now: "6:30",
  },
  {
    who: "working from home in Chennai",
    text: "Gym 6.30, then WFH 9 to 6, have to pick parcel from post office before 5, mummy's doctor appointment at 4:30, dinner at Saravana Bhavan at 8. Power cut since morning",
    stops: [
      "6:30 gym",
      "9:00-18:00 work",
      "<17:00 parcel post office",
      "16:30 mummy doctor",
      "20:00 dinner at Saravana Bhavan",
    ],
    asks: ["power"],
    now: "6:00",
  },
  {
    who: "errands in Delhi",
    text: "tmrw 10am passport office, 12 bank work, 3 pm meeting with CA, 6 pm temple with amma. Metro is not running",
    stops: ["10:00 passport office", "12:00 bank", "15:00 meeting with CA", "18:00 temple with amma"],
    wrong: ["rides slower"],
  },
  // Talking, not typing
  {
    who: "voice note",
    text: "ok so um today is a bit mad, basically I've got a standup at nine fifteen and then like straight after that I'm interviewing a candidate, that's at ten, then lunch with Priya at one ish, and oh yeah I need to pick up Leo at three fifteen because Tom can't do it, and then there's dinner at my mum's at seven",
    stops: [
      "9:15 standup",
      "10:00 interview candidate",
      "13:00 lunch with Priya",
      "15:15 pick up Leo",
      "19:00 dinner mum",
    ],
    wrong: ["?Tom"],
    helps: ["Tom never"],
  },
  {
    who: "voice note about the gas man",
    text: "right so I've got the gas engineer coming sometime between 8 and 12 which is annoying, need to be at work for 1, finish at 9, and somewhere in there I have to ring the council. The gas man just texted he's coming at 2",
    stops: ["8:00-12:00 gas engineer", "13:00 work"],
    wrong: ["gas engineer to 14:00"],
    asks: ["council"],
  },
  {
    who: "one long sentence",
    text: "I'm meeting Jo at the station at 11 and then we're going for brunch and then at 3 I've got therapy and after that I'm cooking dinner for 6 people at 7",
    stops: ["11:00 Jo station", "?~ brunch", "15:00 therapy", "19:00 cook dinner"],
  },
  {
    who: "boiler",
    text: "cant believe it. boiler broke. Engineer can only come 1-3. i was meant to be at my desk 9-5, have a presentation at 2, and get Sam from after school club at 5.30",
    stops: ["13:00-15:00 engineer", "9:00-17:00 desk", "14:00 presentation", "17:30 Sam after school club"],
    wrong: [],
    asks: ["boiler"],
    clashes: true,
  },
  {
    who: "from home with calls",
    text: "I work 10-4 from home with a call at 11 and another one at 3, picking up my niece at 4.45 and going to the cinema at 6",
    stops: [
      "10:00-16:00 work from home",
      "11:00 call",
      "15:00 call",
      "16:45 pick up your niece",
      "18:00 cinema",
    ],
  },
  // Lists
  {
    who: "no commas at all",
    text: "Monday: 9 dentist 10:30 haircut 12 lunch 2 nails 4 pick up dry cleaning",
    stops: ["9:00 dentist", "10:30 haircut", "12:00 lunch", "14:00 nails", "16:00 pick up dry cleaning"],
  },
  {
    who: "bullets",
    text: "- standup 9.30\n- deep work 10 to 12\n- lunch\n- 1:1s 1pm-3pm\n- Ollie's parents evening 5.40\n- date night 8\nBabysitter cancelled!!",
    stops: [
      "12:00 lunch",
      "9:30 standup",
      "10:00-12:00 deep work",
      "13:00-15:00 1:1s",
      "17:40 Ollie's parents evening",
      "20:00 date night",
    ],
    wrong: ["babysitter", "?new look after"],
  },
  {
    who: "manager",
    text: "8am breakfast meeting, 9.30-11 workshop, 11.15 call with Tokyo, lunch 12.15, 1.30 board meeting, 4 leave to get kids, 6 dinner. board meeting has been pulled forward to 11",
    stops: [
      "8:00 breakfast meeting",
      "9:30-11:00 workshop",
      "11:15 call with Tokyo",
      "12:15 lunch",
      "13:30 board meeting",
      "16:00 kids",
      "18:00 dinner",
    ],
    wrong: ["board meeting to 11:00"],
    now: "7:00",
  },
  {
    who: "driving test",
    text: "Driving test at 11:24!! lesson before at 10, work 2 to 8, gf's birthday so dinner at 8.30. instructor is ill",
    stops: ["11:24 driving test", "10:00 lesson", "14:00-20:00 work", "20:30 dinner"],
    wrong: ["lesson off"],
  },
  {
    who: "birthday party",
    text: "9-10 spin class. 10.30 get nails done. 12 collect cake. 3-6 Ruby's 5th birthday party at ours. 6.30 tidy up. The cake shop has shut",
    stops: [
      "9:00-10:00 spin class",
      "10:30 nails",
      "12:00 collect cake",
      "15:00-18:00 Ruby's 5th birthday party",
      "18:30 tidy up",
    ],
    wrong: ["cake off"],
  },
  {
    who: "at signs",
    text: "call with bank @ 10, lunch @ noon, kids @ 3, wine @ 9",
    stops: ["10:00 call with bank", "12:00 lunch", "15:00 kids", "21:00 wine"],
  },
  {
    who: "interview",
    text: "Interview at Google 2pm, need to prep before, suit from dry cleaners by 12, train at 12.50. trains are a mess",
    stops: ["14:00 interview at Google", "?~ prep", "-12:00 suit", "12:50 train"],
    wrong: ["rides slower", "?train off"],
  },
  {
    who: "cat at the vet",
    text: "vet 8:50 w the cat, work from 10, standup 10.15, lunch 1, cat pickup 4.30, book club 7.30. Vet says cat has to stay overnight",
    stops: [
      "8:50 vet with the cat",
      "10:00 work",
      "10:15 standup",
      "13:00 lunch",
      "16:30 cat pickup",
      "19:30 book club",
    ],
    wrong: ["?cat pickup off"],
  },
  {
    who: "commuter",
    text: "6.45 run, 8 school run, 9-5 work, 5.30 school run, 7.30 PTA meeting. Stuck in traffic",
    stops: ["6:45 run", "8:00 school run", "9:00-17:00 work", "17:30 school run", "19:30 PTA meeting"],
    wrong: ["rides slower | you until"],
    now: "6:30",
  },
  {
    who: "waiting at the hospital",
    text: "hospital appointment 9.40, might take 2 hours, then back to work until 5.30, kids dinner 6. running late, the appointment hasn't started yet",
    stops: ["9:40-11:40 hospital appointment", "-17:30 work", "18:00 kids dinner"],
    wrong: ["you | hospital appointment"],
  },
  {
    who: "military",
    text: "standup 1000, lunch 1230, review 1500, leave 1730",
    stops: ["10:00 standup", "12:30 lunch", "15:00 review", "17:30 leaving"],
  },
  {
    who: "French clock",
    text: "Dentist 15h30, kids 17h, dinner 20h",
    stops: ["15:30 dentist", "17:00 kids", "20:00 dinner"],
  },
  {
    who: "British clock",
    text: "Pick up Maya half 3, violin quarter to 5, tea half 5, bath by 7, story 7.30. violin teacher's cancelled",
    stops: ["15:30 pick up Maya", "16:45 violin", "17:30 tea", "-19:00 bath", "19:30 story"],
    wrong: ["violin off"],
  },
  {
    who: "nine to five",
    text: "9 til 5 at the office, lunch 12-1 with Omar, gym after work, date at 8. I've been asked to stay an extra hour",
    stops: ["9:00-17:00 office", "12:00-13:00 lunch with Omar", "~ gym", "20:00 date"],
    wrong: ["office to -18:00"],
  },
  {
    who: "late friend",
    text: "9 coffee with Nina, 11 pilates, 1 lunch, 3 hair. nina is running 20 min late",
    stops: ["9:00 coffee with Nina", "11:00 pilates", "13:00 lunch", "15:00 hair"],
    wrong: ["coffee to 9:20 | Nina until 9:20"],
  },
  {
    who: "teenager",
    text: "the usual: bus 7.20, school 8 to 3, homework, piano 4.30, dinner at 6, bed by 9. I missed the bus",
    stops: ["7:20 bus", "8:00-15:00 school", "16:30 piano", "18:00 dinner", "21:00 bed"],
    wrong: ["bus off | you"],
    asks: ["homework"],
    now: "7:00",
  },
  {
    who: "friends who bail",
    text: "11am brunch with Kim & Theo, 2pm matinee, 6 back home to feed the cats, 8 poker. Kim and Theo bailed",
    stops: ["11:00 brunch with Kim", "14:00 matinee", "18:00 feed the cats", "20:00 poker"],
    wrong: ["kim | brunch off", "?theo"],
  },
  {
    who: "bad speller",
    text: "dentsit 10, luch with sam 12.30, meetign with boss 2, pcik up kids 3.30, diner at 7",
    stops: [
      "10:00 dentist",
      "12:30 lunch with Sam",
      "14:00 meeting with your boss",
      "15:30 pick up the kids",
      "19:00 dinner",
    ],
  },
  // Words left out on a list have to be back in the title, because it will stand in a sentence.
  {
    who: "short words, family",
    text: "take kids to school 8.30am, lunch with neighbour 12, son's football 3, daughter's recital 5, feed cat 7pm",
    stops: [
      "8:30 take the kids to school",
      "12:00 lunch with your neighbour",
      "15:00 your son's football",
      "17:00 your daughter's recital",
      "19:00 feed the cat",
    ],
  },
  {
    who: "short words, errands",
    text: "gp 9, mot 11, get car from garage 1, 1:1 with manager 3, boss's birthday 5",
    stops: [
      "9:00 gp",
      "11:00 mot",
      "13:00 get the car",
      "15:00 1:1 with your manager",
      "17:00 your boss's birthday",
    ],
  },
];

/** What a second reader found, each with a few more of the same kind. Written down before the reader saw them. */
export const MORE: readonly Typed[] = [
  // The car or the bike is gone, in all the ways people say so
  {
    who: "flat tyre",
    text: "Gym at 7, standup 9:30, 1:1 with Maya at 11, lunch with Tom 12:30, demo to the client at 3, daughter's recital at 6. Got a flat tyre",
    now: "6:00",
    stops: [
      "7:00 gym",
      "9:30 standup",
      "11:00 1:1 with Maya",
      "12:30 lunch with Tom",
      "15:00 demo to the client",
      "18:00 recital",
    ],
    wrong: ["rides slower"],
  },
  {
    who: "puncture",
    text: "dentist 10, coffee with Li at 11.30. got a puncture on the way",
    stops: ["10:00 dentist", "11:30 coffee with Li"],
    wrong: ["rides slower"],
  },
  {
    who: "car in the shop",
    text: "Pick up Zara at 3, Costco at 5. Car is in the shop",
    stops: ["15:00 pick up Zara", "17:00 costco"],
    wrong: ["rides slower"],
  },
  {
    who: "stolen bike",
    text: "lab 9-11, shift at 2, my bike got stolen",
    stops: ["9:00-11:00 lab", "14:00 shift"],
    wrong: ["rides slower"],
  },
  {
    who: "phone battery",
    text: "call with Ines at 9, lunch 1. phone battery is dead",
    stops: ["9:00 call with Ines", "13:00 lunch"],
    asks: ["phone"],
  },
  // Flights, and things without a time beside them
  {
    who: "flight cancelled",
    text: "flight to Berlin at 2pm, call with investors 10am, pick up laptop from the repair shop, dinner with Anna at 8. flight got cancelled",
    now: "6:00",
    stops: ["14:00 flight to Berlin", "10:00 call with investors", "20:00 dinner with Anna"],
    asks: ["laptop"],
    wrong: ["flight to Berlin off"],
  },
  // Meals and a morning run have a usual hour
  {
    who: "usual hours",
    text: "morning run, 9-12 deep work, lunch, 1pm interview, 3pm school pickup, 7pm date night. babysitter just cancelled",
    now: "6:00",
    stops: [
      "7:00 morning run",
      "9:00-12:00 deep work",
      "12:00 lunch",
      "13:00 interview",
      "15:00 school pickup",
      "19:00 date night",
    ],
    wrong: ["babysitter", "?new look after"],
  },
  {
    who: "three meals",
    text: "breakfast, meeting 10-11, lunch, dentist at 3, dinner",
    now: "7:00",
    stops: ["8:00 breakfast", "10:00-11:00 meeting", "12:30 lunch", "15:00 dentist", "19:00 dinner"],
  },
  {
    who: "late lunch",
    text: "workshop 11 to 1.30\nlunch\ncall with Pia 3",
    stops: ["11:00-13:30 workshop", "13:30 lunch", "15:00 call with Pia"],
  },
  {
    who: "dinner with somebody",
    text: "haircut at 4, dinner with Omar",
    stops: ["16:00 haircut"],
    asks: ["dinner"],
  },
  // Bare verbs
  {
    who: "teacher with a migraine",
    text: "teach 9 to 12, office hours 1-2, faculty meeting at 3, take mum to the hospital at 4:30. I woke up with a migraine",
    now: "6:00",
    stops: [
      "9:00-12:00 teaching",
      "13:00-14:00 office hours",
      "15:00 faculty meeting",
      "16:30 take mum to the hospital",
    ],
    wrong: ["you home"],
  },
  {
    who: "writer",
    text: "write 9-12, swim 1, present at 3, cook 6",
    stops: ["9:00-12:00 writing", "13:00 swim", "15:00 present", "18:00 cook"],
  },
  { who: "coach", text: "coach 4 to 6 then study until 9", stops: ["16:00-18:00 coaching", "-21:00 study"] },
  // The heading of the day is not a stop
  {
    who: "wedding heading",
    text: "Wedding today! hair at 9, photographer at 11, ceremony at 2, dinner at 6. the photographer is stuck in traffic and will be an hour late",
    now: "6:00",
    stops: ["9:00 hair", "11:00 photographer", "14:00 ceremony", "18:00 dinner"],
    wrong: ["photographer to 12:00"],
  },
  {
    who: "moving heading",
    text: "Moving day. van at 8, keys at noon, pizza with the helpers 6",
    now: "7:00",
    stops: ["8:00 van", "12:00 keys", "18:00 pizza"],
  },
  {
    who: "big day heading",
    text: "Big day tomorrow: exam 10-12, lunch 1, results at 5",
    stops: ["10:00-12:00 exam", "13:00 lunch", "17:00 results"],
  },
  {
    who: "birthday heading",
    text: "Kids' birthday! cake pickup 11, party 2-5, bath 7",
    stops: ["11:00 cake pickup", "14:00-17:00 party", "19:00 bath"],
  },
  {
    who: "exam without a time",
    text: "gym at 7, exam today, dinner at 8",
    now: "6:00",
    stops: ["7:00 gym", "20:00 dinner"],
    asks: ["exam"],
  },
  // Somebody else is late, said in two breaths
  {
    who: "late mum",
    text: "lunch with mum at 1, cinema at 4. mum's train is delayed and she'll be 40 minutes late",
    stops: ["13:00 lunch with mum", "16:00 cinema"],
    wrong: ["lunch with mum to 13:40 | mum until 13:40"],
  },
  {
    who: "late plumber",
    text: "plumber at 10, yoga at 12. The plumber got held up and won't be here till 2",
    stops: ["10:00 plumber", "12:00 yoga"],
    wrong: ["plumber to 14:00"],
  },
  {
    who: "guest in traffic",
    text: "tennis with Rob at 10, lunch 1. Rob is stuck in traffic",
    stops: ["10:00 tennis with Rob", "13:00 lunch"],
    wrong: ["tennis with Rob to 10:30 | Rob until 10:30"],
  },
  // Bad news that changes nothing we can see
  {
    who: "laptop and a deadline",
    text: "submit hackathon project by 5pm, standup at 10, dentist at 2, call mom. laptop died",
    now: "6:00",
    stops: ["-17:00 submit hackathon project", "10:00 standup", "14:00 dentist"],
    asks: ["call mom", "laptop"],
  },
  {
    who: "cafe owner",
    text: "open the cafe at 7, supplier at 10, lunch rush 12-2, accountant at 4, close up at 8. barista called in sick",
    now: "6:00",
    stops: [
      "7:00 open the cafe",
      "10:00 supplier",
      "12:00-14:00 lunch rush",
      "16:00 accountant",
      "20:00 close up",
    ],
    asks: ["barista"],
  },
  {
    who: "stranger who bails",
    text: "band practice at 6, dinner at 8. Marco can't come",
    stops: ["18:00 band practice", "20:00 dinner"],
    asks: ["Marco"],
  },
  {
    who: "ill colleague",
    text: "standup 9.30, review with Kim at 11. Kim is ill and Deepa is off sick",
    stops: ["9:30 standup", "11:00 review with Kim"],
    wrong: ["kim"],
    asks: ["Deepa"],
  },
  // Shorthand
  {
    who: "slashes",
    text: "10am board meeting, 12 lunch w/ Raj, 2:30 vet for the dog, 5pm yoga. board meeting moved to 2",
    now: "6:00",
    stops: ["10:00 board meeting", "12:00 lunch with Raj", "14:30 vet for the dog", "17:00 yoga"],
    wrong: ["board meeting to 14:00"],
  },
  {
    who: "slash without a space",
    text: "coffee w/Ana 10, drinks w/ the team 6",
    stops: ["10:00 coffee with Ana", "18:00 drinks with the team"],
  },
  // Shifts that start when the boss says so, and end in the morning
  {
    who: "start at seven",
    text: "gym 10, lunch with Sue 1, bar shift 9 to 2. My boss says I start at 7pm",
    stops: ["10:00 gym", "13:00 lunch with Sue", "21:00-26:00 bar shift"],
    wrong: ["bar shift to 19:00"],
  },
  {
    who: "start with nothing known",
    text: "dinner at 7. They told me to be in at 4",
    stops: ["19:00 dinner", "16:00 work"],
  },
  {
    who: "night shift behind them",
    text: "Night shift until 7, dentist at 11, lunch with Sam at 1",
    stops: ["-7:00 night shift", "11:00 dentist", "13:00 lunch with Sam"],
  },
  {
    who: "night shift ahead",
    text: "optician 3, dinner 6, night shift 10 to 6",
    stops: ["15:00 optician", "18:00 dinner", "22:00-30:00 night shift"],
  },
  {
    who: "kids without a verb",
    text: "Kids from school 3.30, swimming 4.30",
    stops: ["15:30 kids from school", "16:30 swimming"],
  },
  {
    who: "bare school run",
    text: "Drop off 8.30, client call 10, pick up 3",
    stops: ["8:30 drop off", "10:00 client call", "15:00 pick up"],
  },
];

/** Who could help: said along with the day, or later on, when the page asks for it. */
export const HELP: readonly Typed[] = [
  {
    who: "ill, with a husband",
    text: "standup at 9, pick up Leo at 3, client call at 4. I have a fever. My husband Tom can help",
    stops: ["9:00 standup", "15:00 pick up Leo", "16:00 client call"],
    wrong: ["you home"],
    helps: ["Tom"],
  },
  {
    who: "mum all day",
    text: "nursery run 8.30, clinic 11, pick up Zara 3. I threw up all night. My mum is around all day.",
    stops: ["8:30 nursery run", "11:00 clinic", "15:00 pick up Zara"],
    wrong: ["you home"],
    helps: ["Mum"],
  },
  {
    who: "free after two",
    text: "swimming with Ada at 11, pick up Ben 3.15. car won't start. Tom is free after 2",
    stops: ["11:00 swimming with Ada", "15:15 pick up Ben"],
    wrong: ["rides slower"],
    helps: ["Tom 14:00-24:00"],
  },
  {
    who: "a sister who drives",
    text: "airport 2pm, dinner 8. my car broke down. my sister Ana can drive",
    stops: ["14:00 airport", "20:00 dinner"],
    wrong: ["rides slower"],
    helps: ["Ana"],
  },
  {
    who: "ask Jo",
    text: "pick up Mia 3, meeting till 4 from 2. ask Jo",
    stops: ["15:00 pick up Mia", "14:00-16:00 meeting"],
    helps: ["Jo"],
    clashes: true,
  },
  {
    who: "a neighbour without a name",
    text: "8.45 school run, 10 dentist. My back is gone. my neighbour could do it",
    stops: ["8:45 school run", "10:00 dentist"],
    wrong: ["you home"],
    helps: ["Your neighbour"],
  },
  {
    who: "husband is home",
    text: "gym 7, kids to school 8.30, work 9-5. I have a migraine and my husband Tom is home",
    stops: ["7:00 gym", "8:30 kids to school", "9:00-17:00 work"],
    wrong: ["you home"],
    helps: ["Tom"],
    now: "6:00",
  },
  // In brackets, and the stop stays
  {
    who: "in brackets",
    text: "8am drop off Mia (Jo can do it if needed), 9 standup",
    stops: ["8:00 drop off Mia", "9:00 standup"],
    helps: ["Jo"],
    now: "7:00",
  },
  {
    who: "brackets with a time",
    text: "pick up Leo 3 (my mum could too, she's free from 1), call 4",
    stops: ["15:00 pick up Leo", "16:00 call"],
    helps: ["Mum 13:00-24:00"],
  },
  {
    who: "brackets of no use",
    text: "8am drop off Mia (she hates it), 9 standup (30 min), dentist 11 (Leo), lunch 1 (nice place, booked by Jo), party 7 (bring wine!)",
    now: "7:00",
    stops: ["8:00 drop off Mia", "9:00-9:30 standup", "11:00 dentist with Leo", "13:00 lunch", "19:00 party"],
  },
  {
    who: "brackets with bad news",
    text: "gym 9 (cancelled), lunch with Bo 1 (moved to 2), call 4 (online)",
    stops: ["9:00 gym", "13:00 lunch with Bo", "16:00 call"],
    wrong: ["gym off", "lunch with Bo to 14:00"],
  },
  // When
  {
    who: "until four",
    text: "pick up Leo 5, gym 6. I'm ill. Dad can help until 4",
    stops: ["17:00 pick up Leo", "18:00 gym"],
    wrong: ["you home"],
    helps: ["Dad 8:00-16:00"],
  },
  {
    who: "between",
    text: "vet 2, pick up Kai 3.30. bike got stolen. My friend Lou is free between 1 and 3",
    stops: ["14:00 vet", "15:30 pick up Kai"],
    wrong: ["rides slower"],
    helps: ["Lou 13:00-15:00"],
  },
  {
    who: "not before noon",
    text: "pick up Leo 12.30, physio 10. I feel awful. Kim can take over but not before noon",
    stops: ["12:30 pick up Leo", "10:00 physio"],
    wrong: ["you home"],
    helps: ["Kim 12:00-24:00"],
  },
  {
    who: "two of them, each with a time",
    text: "school run 8.30, pick up 3. fever. Tom is free after 2 and Jo until 12",
    stops: ["8:30 school run", "15:00 pick up"],
    wrong: ["you home"],
    helps: ["Tom 14:00-24:00", "Jo 8:00-12:00"],
  },
  {
    who: "in the morning",
    text: "drop off Ida 9, dentist 4. Sprained my ankle. Grandma can help in the morning",
    stops: ["9:00 drop off Ida", "16:00 dentist"],
    wrong: ["you home"],
    helps: ["Grandma 8:00-12:00"],
  },
  {
    who: "home by six",
    text: "football practice with Leo 6.30, dinner 8. I'm sick. my wife gets home by 6",
    stops: ["18:30 football practice with Leo", "20:00 dinner"],
    wrong: ["you home"],
    helps: ["Your wife 18:00-24:00"],
  },
  {
    who: "a colleague",
    text: "standup 9, demo to the client 2. lost my voice. my colleague Raj can cover the demo",
    stops: ["9:00 standup", "14:00 demo to the client"],
    wrong: ["you home"],
    helps: ["Raj"],
  },
  // The opposite
  {
    who: "can't help",
    text: "pick up Leo at 3. I have a fever. Tom can't help, Jo is away",
    stops: ["15:00 pick up Leo"],
    wrong: ["you home"],
    helps: ["Tom never", "Jo never"],
  },
  {
    who: "away till Thursday",
    text: "pick up Leo at 3, call 4. My husband is away until Thursday. My mum can come over though",
    stops: ["15:00 pick up Leo", "16:00 call"],
    helps: ["Your husband never", "Mum"],
  },
  {
    who: "busy and then free",
    text: "pick up Leo at 3. I'm ill. Jo is busy until 2 but then she can help",
    stops: ["15:00 pick up Leo"],
    wrong: ["you home"],
    helps: ["Jo 14:00-24:00"],
  },
  // Not somebody who helps
  {
    who: "a lift by dad stays a stop",
    text: "9 standup, Dad can pick up Leo at 3, lunch is free, parking is free after 6",
    stops: ["9:00 standup", "15:00 pick up Leo"],
    asks: [],
  },
  // Later, when the day exists and the page asks "Who could help?"
  {
    who: "bare name",
    before: "school run 8.30, pick up Leo at 3. I have a fever",
    text: "Tom",
    stops: [],
    helps: ["Tom"],
  },
  {
    who: "bare small name",
    before: "pick up Leo at 3. I have a fever",
    text: "tom",
    stops: [],
    helps: ["Tom"],
  },
  {
    who: "bare sister",
    before: "pick up Leo at 3. I have a fever",
    text: "my sister Ana",
    stops: [],
    helps: ["Ana"],
  },
  {
    who: "a name and a maybe",
    before: "pick up Leo at 3. I have a fever",
    text: "my sister Ana, maybe",
    stops: [],
    helps: ["Ana"],
  },
  {
    who: "either of them",
    before: "pick up Leo at 3. I have a fever",
    text: "Tom or Jo",
    stops: [],
    helps: ["Tom", "Jo"],
  },
  {
    who: "three with commas",
    before: "pick up Leo at 3. I have a fever",
    text: "Tom, my mum, maybe the neighbour",
    stops: [],
    helps: ["Tom", "Mum", "Your neighbour"],
  },
  {
    who: "bare name with a time",
    before: "pick up Leo at 3. I have a fever",
    text: "Tom after 2",
    stops: [],
    helps: ["Tom 14:00-24:00"],
  },
  { who: "nobody", before: "pick up Leo at 3. I have a fever", text: "nobody", stops: [] },
  {
    who: "nobody, in a sentence",
    before: "pick up Leo at 3. I have a fever",
    text: "there is no one, sorry",
    stops: [],
  },
  {
    who: "somebody we know",
    before: "pick up Leo at 3, dinner with Tom 7. I have a fever",
    text: "Tom can do it, he's free from 1",
    stops: [],
    helps: ["Tom 13:00-24:00"],
  },
  {
    who: "she changed her mind",
    before: "pick up Leo at 3. I have a fever. Jo is away",
    text: "Jo can help after all",
    stops: [],
    helps: ["Jo"],
  },
  {
    who: "a new time",
    before: "pick up Leo at 3. I have a fever. Tom is free after 2",
    text: "Tom is only free after 4",
    stops: [],
    helps: ["Tom 16:00-24:00"],
  },
  {
    who: "a sentence later",
    before: "pick up Leo at 3. car won't start",
    text: "my flatmate can lend a hand",
    stops: [],
    helps: ["Your flatmate"],
  },
  { who: "a name in a day that works", before: "pick up Leo at 3", text: "Tom", stops: [], asks: ["Tom"] },
  {
    who: "one sentence about her, two verbs",
    text: "standup 9, pick up Leo 3, dinner 7. fever. my sister in law lives nearby and could pick him up",
    stops: ["9:00 standup", "15:00 pick up Leo", "19:00 dinner"],
    wrong: ["you home until 24:00"],
    helps: ["Your sister-in-law"],
  },
  {
    who: "a neighbour with a car until noon",
    text: "Drop off Mia 8.30, meeting 10, pickup 3.15. Car's dead. Our neighbour Pat has a car and is around until noon",
    stops: ["8:30 drop off Mia", "10:00 meeting", "15:15 pickup"],
    wrong: ["rides slower"],
    helps: ["Pat 8:00-12:00"],
  },
  {
    who: "one can, one can't",
    text: "10 dentist, 3 pick up Leo. I'm sick. Tom can help but Jo can't",
    stops: ["10:00 dentist", "15:00 pick up Leo"],
    wrong: ["you home until 24:00"],
    helps: ["Tom", "Jo never"],
  },
  {
    who: "works until five",
    text: "dentist 10, deep work until 12, pick up Leo 3. I'm sick. Tom works until 5, my wife is working from home",
    stops: ["10:00 dentist", "-12:00 deep work", "15:00 pick up Leo"],
    wrong: ["you home until 24:00"],
    helps: ["Tom 17:00-24:00", "Your wife"],
  },
  {
    who: "nobody to help",
    text: "dentist 10, call 2. I need someone to help with Leo. Can Tom help?",
    stops: ["10:00 dentist", "14:00 call"],
    helps: ["Tom"],
  },
  {
    who: "mum is a visitor",
    text: "standup 9, Mum is here at 2, dinner 7",
    stops: ["9:00 standup", "14:00 mum visit", "19:00 dinner"],
  },
];

/** A thing they told us about already, and its new time. Never a second stop. */
export const NEWS: readonly Typed[] = [
  {
    who: "called by its hour",
    text: "yoga 7, call with Sam 9:30, train to Leeds 5:40 pm. The 9:30 call is at 11 now",
    now: "6:30",
    stops: ["7:00 yoga", "9:30 call with Sam", "17:40 train"],
    wrong: ["call with Sam to 11:00-11:30"],
  },
  {
    who: "my 3 o'clock, said later",
    before: "standup 9, dentist 3, dinner 7",
    text: "my 3 o'clock got moved to 4",
    stops: [],
    wrong: ["dentist to 16:00-16:40"],
  },
  {
    who: "my shift starts at 11 now",
    text: "I have an exam at 10, group project at 12, work shift from 2 to 6, then dinner with my parents at 7. My shift starts at 11 now",
    stops: ["10:00 exam", "12:00 group project", "14:00-18:00 shift", "19:00 dinner parents"],
    wrong: ["shift to 11:00-15:00"],
  },
  {
    who: "class starts at 9 now",
    text: "class 10, lunch 12, gym 6. my class starts at 9 now",
    stops: ["10:00 class", "12:00 lunch", "18:00 gym"],
    wrong: ["class to 9:00-10:00"],
  },
  {
    who: "at 3 instead",
    text: "standup 9, client meeting 2, dinner 7. the meeting is at 3 instead",
    stops: ["9:00 standup", "14:00 client meeting", "19:00 dinner"],
    wrong: ["client meeting to 15:00-15:45"],
  },
  {
    who: "pickup is at 2 today",
    text: "drop off Leo 8.30, standup 9.30, pick up Leo 3.15, dinner 7. pickup is at 2 today",
    stops: ["8:30 drop off Leo", "9:30 standup", "15:15 pick up Leo", "19:00 dinner"],
    wrong: ["pick up Leo to 14:00-14:15"],
  },
  {
    who: "practice got moved up",
    text: "work 9-3, football practice 5, dinner 7. practice got moved up to 4",
    stops: ["9:00-15:00 work", "17:00 football practice", "19:00 dinner"],
    wrong: ["football practice to 16:00-17:00"],
  },
  {
    who: "oh, and the dentist",
    text: "Dentist 11, lunch with Kim 1, flight 6pm. Oh, and the dentist is at 10",
    stops: ["11:00 dentist", "13:00 lunch with Kim", "18:00 flight"],
    wrong: ["dentist to 10:00-10:40"],
  },
  {
    who: "shift with both ends",
    text: "yoga 7, shift 2-10. my shift is 12 to 8 now",
    now: "6:30",
    stops: ["7:00 yoga", "14:00-22:00 shift"],
    wrong: ["shift to 12:00-20:00"],
  },
  {
    who: "which of the two calls",
    text: "call with Ana 10, call with Bo 2, dinner 7. The call with Bo is at 4 now",
    stops: ["10:00 call with Ana", "14:00 call with Bo", "19:00 dinner"],
    wrong: ["call with Bo to 16:00-16:30"],
  },
  {
    who: "after a comma",
    text: "breakfast 8, exam 10, lunch 1, exam is now at 11.30",
    now: "7:00",
    stops: ["8:00 breakfast", "10:00 exam", "13:00 lunch"],
    wrong: ["exam to 11:30"],
  },
  {
    who: "said later",
    before: "class 10, lunch 12, gym 6",
    text: "class is at 9 now",
    stops: [],
    wrong: ["class to 9:00-10:00"],
  },
  {
    who: "said later, without now",
    before: "dentist 11, pick up Leo 3.15",
    text: "My dentist appointment is at 2",
    stops: [],
    wrong: ["dentist to 14:00-14:40"],
  },
  {
    who: "the other meeting",
    text: "I have a meeting at 10. The other meeting is at 3. Lunch at 12.30",
    stops: ["10:00 meeting", "15:00 meeting", "12:30 lunch"],
  },
  {
    who: "prep is not the meeting",
    text: "Meeting prep 9. The meeting is at 10. Lunch 12.30",
    stops: ["9:00 meeting prep", "10:00 meeting", "12:30 lunch"],
  },
  {
    who: "the same time again",
    text: "Exam at 10, lunch 1, call mum 5. The exam starts at 10",
    stops: ["10:00 exam", "13:00 lunch", "17:00 call mum"],
  },
  {
    who: "actually",
    text: "gym at 6 work 9 to 5 actually gym at 7",
    stops: ["6:00 gym", "9:00-17:00 work"],
    wrong: ["gym to 7:00-8:00 | gym to 19:00-20:00"],
  },
  {
    who: "no, at 11",
    text: "dentist 10. No, dentist at 11. Sorry, lunch at 1",
    stops: ["10:00 dentist", "13:00 lunch"],
    wrong: ["dentist to 11:00-11:40"],
  },
  // Every such thing in the day
  {
    who: "no trains today",
    text: "train to Leeds 10, dentist 2, train home 6. no trains today",
    stops: ["10:00 train to Leeds", "14:00 dentist", "18:00 train home"],
    wrong: ["train to leeds off", "train home off", "rides slower"],
  },
  {
    who: "all flights are cancelled",
    text: "flight to Rome 9, meeting in Rome 2, flight home 7pm. all flights are cancelled",
    stops: ["9:00 flight to Rome", "14:00 meeting", "19:00 flight home"],
    wrong: ["flight to rome off", "flight home off"],
  },
  {
    who: "the airport is closed",
    text: "flight 11, connecting flight 3, hotel check in 6. The airport is shut",
    stops: ["11:00 flight", "15:00 connecting flight", "18:00 check in"],
    wrong: ["connecting flight off", "flight off"],
  },
  {
    who: "the tube is down",
    text: "meeting 10, dentist 2. the tube is down",
    stops: ["10:00 meeting", "14:00 dentist"],
    wrong: ["rides slower"],
  },
  {
    who: "a bus is no train",
    text: "bus to town 9, dentist 10, train to Bath 1. no trains today",
    stops: ["9:00 bus", "10:00 dentist", "13:00 train to Bath"],
    wrong: ["train to bath off", "rides slower"],
  },
  {
    who: "no buses",
    text: "standup 9, gym 6. there are no buses today",
    stops: ["9:00 standup", "18:00 gym"],
    wrong: ["rides slower"],
  },
  {
    who: "ferries",
    text: "ferry to the island 10, picnic 1, ferry back 5. ferries aren't running",
    stops: ["10:00 ferry", "13:00 picnic", "17:00 ferry back"],
    wrong: ["ferry to the island off", "ferry back off", "?rides slower"],
  },
  {
    who: "a train down to Brighton",
    text: "Train down to Brighton 9.30, lunch 1",
    stops: ["9:30 train", "13:00 lunch"],
  },
  // A part of the day is a time too
  {
    who: "morning: laundry",
    text: "morning: laundry. 11am plumber",
    stops: ["9:00 laundry", "11:00 plumber"],
  },
  {
    who: "all three parts",
    text: "Morning: emails, laundry. Afternoon: groceries. Evening: dinner with Jo",
    stops: ["8:45 emails", "10:30 laundry", "14:45 groceries", "19:00 dinner with Jo"],
  },
  {
    who: "between the ones with a time",
    text: "Morning - gym 7, deep work. Afternoon - call with Raj 3, reading",
    now: "6:30",
    stops: ["7:00 gym", "<12:00 deep work", "15:00 call with Raj", "~ reading"],
  },
  {
    who: "this afternoon, in the morning",
    text: "call mum this afternoon, standup 9, laundry in the morning",
    stops: ["~ call mum", "9:00 standup", "<12:00 laundry"],
  },
  {
    who: "evening with a gym in it",
    text: "evening: pack for Rome, call dad. 6pm gym",
    stops: ["~ pack for Rome", "~ call dad", "18:00 gym"],
  },
  {
    who: "homework after school",
    text: "morning: dentist 9.30, coffee with Ana. afternoon: nap, pick up Leo 3.15, homework with Leo",
    stops: [
      "9:30 dentist",
      "~ coffee with Ana",
      "<15:15 nap",
      "15:15 pick up Leo",
      "16:30 homework with Leo",
    ],
  },
  {
    who: "no room in the morning",
    text: "morning: workshop 8-12, laundry. lunch 1",
    stops: ["8:00-12:00 workshop", "13:00 lunch"],
    asks: ["laundry"],
  },
  // How long they plan it for is no news, on a day they are only just telling us
  {
    who: "going to be two hours",
    text: "meeting at 10 is going to be two hours, lunch 1, gym 6 will be about an hour",
    stops: ["10:00-12:00 meeting", "13:00 lunch", "18:00-19:00 gym"],
  },
  // Somebody who is late has an hour of their own, or is asked about. It does not keep you from lunch.
  {
    who: "dentist at 3 is late",
    text: "dentist at 3 is running an hour late, gym 6",
    stops: ["15:00 dentist", "18:00 gym"],
    wrong: ["dentist to 16:00-16:40"],
  },
  {
    who: "a dentist nobody spoke of",
    text: "lunch with Bea at 1, dentist is running an hour late",
    stops: ["13:00 lunch with Bea"],
    asks: ["dentist"],
  },
  {
    who: "the bus is late and so are you",
    text: "work 9, drinks 6. the bus is 20 minutes late",
    stops: ["9:00 work", "18:00 drinks"],
    wrong: ["you until 9:20"],
    clashes: true,
  },
  {
    who: "delayed until",
    text: "checkout 11, taxi 3, flight 5.45. flight delayed until 8",
    stops: ["11:00 checkout", "15:00 taxi", "17:45 flight"],
    wrong: ["flight to 20:00"],
  },
  {
    who: "the vet can't",
    text: "walk Biscuit 7, vet 5.30, dinner 8. the vet has an emergency and can't see us until 6.15",
    now: "6:30",
    stops: ["7:00 walk Biscuit", "17:30 vet", "20:00 dinner"],
    wrong: ["vet until 18:15"],
  },
  // Ill in bed: you may still take a call, and nobody asks it of Marta
  {
    who: "a colleague is ill",
    text: "standup 9.15, 1:1 with Marta 2, climbing 6.30. Marta is out sick",
    stops: ["9:15 standup", "14:00 1:1 with Marta", "18:30 climbing"],
    wrong: ["marta away until 24:00"],
  },
  // No commas, and hardly a word more than the thing and its hour
  {
    who: "three words, three hours",
    text: "lunch 1 dentist 3 gym 6",
    stops: ["13:00 lunch", "15:00 dentist", "18:00 gym"],
  },
  {
    who: "and then the car",
    text: "walk dog 8 vet 10 my car broke down",
    now: "7:30",
    stops: ["8:00 walk dog", "10:00 vet"],
    wrong: ["rides slower"],
  },
  {
    who: "three clients and breakfast",
    text: "clients at 6, 7 and 8am, breakfast, dentist 11",
    now: "5:30",
    stops: ["6:00 client", "7:00 client", "8:00 client", "~ breakfast", "11:00 dentist"],
  },
  {
    who: "the flight that has not left",
    text: "flight at 5, dinner 9",
    now: "7:30",
    stops: ["17:00 flight", "21:00 dinner"],
  },
  {
    who: "the morning is over",
    text: "morning: laundry. call 4",
    now: "14:00",
    stops: ["16:00 call"],
    asks: ["laundry"],
  },
  {
    who: "where they are, and then the day",
    text: "Berlin\n8 breakfast\n10 design meeting\n1 lunch",
    stops: ["8:00 breakfast", "10:00 design meeting", "13:00 lunch"],
  },
  {
    who: "a train to a city is no greeting",
    text: "London 9 to 5 work, dinner 7",
    stops: ["9:00-17:00 work", "19:00 dinner"],
  },
  {
    who: "who they are, and the plan as it was",
    text: "Pooja here. Plan was: standup 9:30, lunch 1",
    stops: ["9:30 standup", "13:00 lunch"],
  },
];

const ILL = "8 bring Leo to school, 9 to 5 work, 3 pick up Leo, 6 dinner. I woke up sick";
/** What people answer to "Who could help?" Whoever is asked something back here is stuck. */
export const ANSWERS: readonly Typed[] = [
  { who: "any time", text: "my sister Kim, any time", before: ILL, stops: [], helps: ["Kim"] },
  { who: "whenever", text: "dad whenever", before: ILL, stops: [], helps: ["Dad"] },
  {
    who: "whenever you need, all day",
    text: "kim: whenever you need. my parents, all day",
    before: ILL,
    stops: [],
    helps: ["Kim", "Mum", "Dad"],
  },
  {
    who: "somebody else's dad",
    text: "Leo's dad after 5",
    before: ILL,
    stops: [],
    helps: ["Leo's dad 17:00-24:00"],
  },
  { who: "one person, told twice", text: "Kim (my sister)", before: ILL, stops: [], helps: ["Kim"] },
  { who: "sure", text: "Sure, my mum", before: ILL, stops: [], helps: ["Mum"] },
  {
    who: "not there, and for how long",
    text: "Jo is away, all day",
    before: ILL,
    stops: [],
    helps: ["Jo never"],
  },
];
