import { KIND_WORDS } from "../kinds.ts";
import type { Day, Person } from "../types.ts";
import { upper } from "../words.ts";
import { flat } from "./text.ts";

/** People who go by what they are to you. Some of them you call that to their face: "Hi Mum". */
const CALLED =
  /^(?:mum|mom|mummy|mommy|dad|daddy|grandma|granny|gran|nan|nana|grandpa|grandad|granddad|amma|appa|papa|nani|dadi)$/;
const FAMILY =
  /^(?:mother|father|wife|husband|partner|girlfriend|boyfriend|fiance|fiancee|brother|sister|aunt|uncle|cousin|nanny|babysitter|sitter|childminder|flatmate|roommate|housemate|friend|mate|neighbour|neighbor|ex|stepmum|stepmom|stepdad|godmother|godfather|grandmother|grandfather|(?:mother|father|brother|sister|son|daughter)-in-law)$/;
const CHILD =
  /^(?:kids?|children|child|son|daughter|baby|toddler|twins|little one|boys?|girls?|grandkids|grandchildren|grandson|granddaughter|niece|nephew)$/;
/** One of them is "your son", more of them are "the kids". */
const ONE_CHILD = /^(?:kid|son|daughter|boy|girl|grandson|granddaughter|niece|nephew)$/;
const COLLEAGUE =
  /^(?:boss|manager|supervisor|colleague|coworker|co-worker|assistant|intern|co-founder|cofounder)$/;
const BUSINESS =
  /^(?:client|customer|accountant|lawyer|solicitor|landlord|agent|bank|investors?|agency|plumber|electrician|cleaner|carer|tutor|coach|instructor|teacher|council)$/;
/** Never the name of a person, wherever they stand. */
const NO_NAME = new Set(
  (
    "i you he she it we they me him her us them a an the my our your his their this that these those some any all both each every no not just also so then and or but if as at by for from in into near of off on out over to up with " +
    "is am are was were be been do does did have has had got get go going will would can could should may might must need want " +
    "monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december " +
    "today tomorrow tonight morning afternoon evening night noon midnight day week early late later soon now again there here home one two three four five six seven eight nine ten eleven twelve " +
    "am pm team group guys lads friends family people everyone everybody someone somebody nobody new old whole big small quick long " +
    // What you fetch, buy, call or meet that is not somebody
    "milk bread food suit dress cake flowers keys key car van bike order ticket tickets medicine meds pills tablets shoes clothes laundry present presents gift gifts takeaway passport wine beer eggs post mail furniture bins dog cat puppy kitten hamster rabbit horse work " +
    "parcel package stuff things bits costume uniform kit coat jacket shirt trousers hat bag suitcase luggage box sofa table chair ladder drill paint wood glasses ring card cards balloon balloons decorations cakes snacks fruit veg meat chicken fish pizza curry ice coal petrol gas nappies formula taxi cab uber lift " +
    "airline insurance reception support hospital garage school museum exhibition gallery flat house apartment beach zoo sun sunset legal marketing sales finance hr ops design product engineering cheese chips sugar men women ladies free fun real sure once first second third good better " +
    "berlin london paris york tokyo delhi mumbai dubai singapore madrid lisbon rome sydney google zoom teams slack"
  ).split(" "),
);

/** The first word of a line has a capital, whatever it is. */
export const isNoName = (word: string) =>
  NO_NAME.has(flat(word)) || CHILD.test(flat(word)) || KIND_WORDS.has(flat(word));

/** Without capitals these are the names that end like a plural. "Costumes" and "prescriptions" are no names. */
const NAME_IN_S =
  /^(?:jess|chris|james|lucas|thomas|marcus|louis|luis|carlos|nicholas|nicolas|charles|agnes|alexis|andreas|angus|curtis|dennis|doris|elias|francis|frances|gus|hans|iris|jesus|jonas|josephus|jules|kris|lars|lewis|lois|mathias|matthias|miles|moses|niklas|niels|otis|paris|phyllis|rhys|ross|silas|tess|tobias|travis|wes|ines|anais|elis|avis|bess|russ|joss)$/;
/** What can come after a name: "pick up noah at 3". In "pick up birthday cake" and "rental car" the first word is no name. */
const AFTER_NAME =
  /^(?:\s*$|\s*[^\p{L}\s]|'s?\b|\s+(?:and|from|at|to|up|off|after|before|with|in|on|for|by|then|home|first|when|who|over|round|about|again|early|later|today|tonight|tomorrow)\b)/iu;

const NAME = "[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'-]*";
/** Whoever you call "Mr Patel" does not do your school run. */
const FORMAL = /^(?:mr|mrs|ms|miss|prof|professor|doctor)$/i;
const FULL_NAME = `(?:(?:mr|mrs|ms|miss|prof|professor|doctor)\\s+)?${NAME}`;
const WITH = new RegExp(`\\b(?:with|w/|and|for)\\s+((?:(?:my|our|the|old|new)\\s+)*${FULL_NAME})`, "gi");
/** Whoever a verb is about: "pick up Leo", "meeting Lena", "call mum". */
export const FETCH =
  "pick(?:s|ing)? up|pick(?:s|ing)?|collect(?:s|ing)?|fetch(?:es|ing)?|drop(?:s|ping)?(?: off)?|get(?:s|ting)?|bring(?:s|ing)?|tak(?:es?|ing)|walk(?:s|ing)?";
const VERB = new RegExp(
  `\\b(?:${FETCH}|look(?:s|ing)? after|babysit(?:s|ting)?|meet(?:ing)?|interview(?:ing)?|call|ring|phone|facetime|see|visit)\\s+((?:(?:my|our|the)\\s+)*${FULL_NAME})`,
  "gi",
);
const OWNER = new RegExp(`(?<!at |\\bSt )\\b(${NAME})'s?\\s+(?!evening|meeting|play)`, "g");
/** What they are to you, with a name after it. */
const RELATIVE =
  /\b(?:(?:my|our) )?(son|daughter|niece|nephew|baby|toddler|aunt|auntie|uncle|cousin|sister|brother|friend|mate|husband|wife|partner|girlfriend|boyfriend|neighbour|neighbor) (?=(\p{Lu}[\p{L}'-]+))/gu;
const BRACKETS = new RegExp(`\\((${NAME})\\)`, "g");

/** In "Will can help" it is a name. */
const NAMES_TOO = /^(?:Will|May|Rose|Summer|Autumn|June|April|August|Paris|Sydney|London)$/;
/** What can be free, or come, and is nobody. */
const NOBODYS =
  /^(?:power|electricity|internet|heating|water|gas|signal|network|boiler|system|website|server|machine|printer|lift|parking|entry|admission|wifi|slot|seat|table|space|calendar|diary|schedule|court|pitch|engineer|technician|courier|driver|gardener|builder|handyman|surveyor|cancel|skip|undo|stop|postpone|headache|rain|storm|maybe|perhaps|probably|possibly|too|also|please|though|both|either|anyone|everyone|which|what|who|why|how|else|help|idk|dunno|god|weather|car|bike|traffic|hers|ours|yours|theirs)$/;

/** Collects the people of a day. Whoever is in it already is found again, also as "my dad". */
export class People {
  readonly all: Person[];
  /** In a text without capitals, "with raj" has to be enough. */
  readonly #lowerCase: boolean;

  constructor(day: Day | undefined, text: string) {
    this.all = day ? [...day.people] : [{ key: "you", name: "You", role: "you", side: "home", ink: 0 }];
    this.#lowerCase = !new RegExp(`[a-z,] [A-Z][a-z]`).test(text);
  }

  get you(): Person {
    return this.all.find((p) => p.role === "you")!;
  }

  /** The person these words name, if they name one. A new person is added. */
  find(said: string, given: { side?: Person["side"]; child?: boolean } = {}): Person | null {
    const words = said.trim().split(/\s+/),
      own = /^(?:my|our|the)$/i.test(words[0]!);
    const word = words[words.length - 1]!.replace(/'s?$/, ""),
      low = flat(word);
    if (/^(?:me|i|myself|i'm|i'll|i've)$/.test(low)) return this.you;
    if (NO_NAME.has(low) || low.length < 2) return null;

    const formal = words.length > 1 && FORMAL.test(words.at(-2)!) ? upper(words.at(-2)!.toLowerCase()) : null;
    if (formal) {
      if (!/^\p{Lu}/u.test(word)) return null;
      const name = `${formal} ${word}`;
      return (
        this.all.find((p) => p.name === name) ??
        this.#add(name, formal === "Doctor" ? "desk" : "adult", "work")
      );
    }
    const known = this.all.find((p) => [low, `your ${low}`, `the ${low}`].includes(p.name.toLowerCase()));
    if (known) {
      if (given.child && known.role === "adult" && !CALLED.test(low) && !FAMILY.test(low))
        return this.#change(known, { role: "child", side: "home" });
      return known;
    }
    if (CALLED.test(low)) return this.#add(upper(low), "adult", "home");
    if (FAMILY.test(low) && own) return this.#add(`Your ${low}`, "adult", "home");
    if (FAMILY.test(low) && /sitter|nanny|childminder/.test(low))
      return this.#add(`The ${low}`, "adult", "home");
    if (FAMILY.test(low) && !NAMES_TOO.test(word)) return this.#add(`Your ${low}`, "adult", "home");
    // "The girls" are your friends as often as your daughters. "My girls" are not.
    if (CHILD.test(low))
      return /^(?:boys?|girls?)$/.test(low) && !/^(?:my|our)$/i.test(words[0]!)
        ? null
        : this.#add(ONE_CHILD.test(low) ? `Your ${low}` : `The ${low}`, "child", "home");
    if (COLLEAGUE.test(low)) return this.#add(`Your ${low}`, "adult", "work");
    if (BUSINESS.test(low)) return this.#add(`The ${low}`, "desk", "work");
    if (KIND_WORDS.has(low)) return null;
    const isName =
      /^[A-ZÀ-ÖØ-Þ]/.test(word) || (this.#lowerCase && !own && (!/s$/.test(low) || NAME_IN_S.test(low)));
    return isName ? this.#add(upper(word), given.child ? "child" : "adult", given.side ?? "home") : null;
  }

  /**
   * Somebody who can take things over, so a grown-up. "My husband Tom" is Tom, and somebody without a name is your neighbour.
   * Sure: only who we know, or who goes by what they are to you. In "deep work until 12" nobody works.
   */
  helper(said: string, { sure = false } = {}): Person | null {
    const theirs =
      /^(?:(?:my|our) )?(?<whose>[\p{L}-]+)'s (?<what>[\p{L}-]+)(?: (?<name>\p{Lu}[\p{L}-]+))?$/iu.exec(
        said,
      )?.groups;
    if (theirs) return this.#relative(theirs.whose!, flat(theirs.what!), theirs.name);
    const words =
      /^(?:(?:my|our|the|a) )?(?:(?:old|best|good|next[ -]door|older|big|little|younger|other) )*(?<what>[\p{L}'-]+)(?: (?<name>[\p{L}'-]+))?$/iu.exec(
        said.replace(/ in law\b/i, "-in-law"),
      )?.groups;
    if (!words) return null;
    const what = flat(words.what!),
      name = words.name,
      side = COLLEAGUE.test(what) ? "work" : "home";
    const isCalled = CALLED.test(what),
      isRelation =
        isCalled || FAMILY.test(what) || COLLEAGUE.test(what) || CHILD.test(what) || what === "family";
    const grownUp = (person: Person | undefined) => (person?.role === "adult" ? person : null);
    const known = (...names: string[]) => this.all.find((p) => names.includes(p.name.toLowerCase()));
    if (name !== undefined && (!isRelation || !(this.#lowerCase || /^\p{Lu}/u.test(name)))) return null;
    if (isRelation && known(`your ${what}`, `the ${what}`, what))
      return grownUp(known(`your ${what}`, `the ${what}`, what));
    const own = name ?? (isRelation ? null : words.what!);
    if (own !== null) {
      const low = flat(own);
      if (known(low)) return grownUp(known(low));
      if (
        (sure && !isRelation) ||
        low.length < 2 ||
        NOBODYS.test(low) ||
        KIND_WORDS.has(low) ||
        CHILD.test(low) ||
        BUSINESS.test(low) ||
        (NO_NAME.has(low) && !NAMES_TOO.test(own))
      )
        return null;
      return this.#add(upper(own), "adult", side);
    }
    return this.#add(
      isCalled ? upper(what) : /sitter|nanny|childminder/.test(what) ? `The ${what}` : `Your ${what}`,
      "adult",
      side,
    );
  }
  /** "Leo's dad" is not yours. */
  #relative(whose: string, what: string, called?: string): Person | null {
    if (!FAMILY.test(what) && !CALLED.test(what)) return null;
    const name = called
      ? upper(called)
      : `${FAMILY.test(flat(whose)) ? `Your ${flat(whose)}` : upper(whose)}'s ${what}`;
    return this.all.find((p) => p.name === name) ?? this.#add(name, "adult", "home");
  }
  /** A business you have an appointment with, so there is somebody to write to. */
  desk(name: string, side: Person["side"]): Person {
    return this.all.find((p) => p.name === name) ?? this.#add(name, "desk", side);
  }

  /** Everybody named in a stretch of text: "with Jo and Ben", "pick up Leo", "Eli's football". */
  in(sentence: string, side: Person["side"]): Person[] {
    const found = new Set<Person>();
    // "My son Leo" and "aunt Rosa" go by their names from here on.
    const said = sentence.replace(RELATIVE, "");
    for (const m of sentence.matchAll(RELATIVE))
      this.find(m[2]!, { side: "home", child: CHILD.test(flat(m[1]!)) });
    let open = false;
    const spots = [WITH, VERB, OWNER, BRACKETS].flatMap((pattern) =>
      [...said.matchAll(pattern)]
        .filter(
          (m) =>
            /^\p{Lu}/u.test(m[1]!) || pattern === OWNER || AFTER_NAME.test(said.slice(m.index + m[0].length)),
        )
        .map((m) => ({ at: m.index, name: m[1]!, and: /^and\b/i.test(m[0]), owner: pattern === OWNER })),
    );
    for (const spot of spots.sort((a, b) => a.at - b.at)) {
      // "And" only goes on with a list of names. "Lunch and Berlin" is not one.
      if (spot.and && !open) continue;
      // Ballet, swimming and homework with a name in front are a child's. "Ella's party" can be anybody's.
      const isChild =
        /^(?:look|babysit)/i.test(said.slice(spot.at)) ||
        (spot.owner &&
          /^\S+ (?:ballet|swimming|football|soccer|gymnastics|judo|karate|dance|piano|violin|homework|nap|bath|bedtime|school|nursery|playdate|sports day|recital|parents'? evening)\b/i.test(
            said.slice(spot.at),
          ));
      const person = this.find(spot.name, { side, child: isChild });
      if (person && person.role !== "you") found.add(person);
      open = person !== null;
    }
    return [...found];
  }

  #add(name: string, role: Person["role"], side: Person["side"]): Person {
    const base =
      name
        .toLowerCase()
        .replace(/^(?:your|the) /, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "person";
    let key = base;
    for (let n = 2; this.all.some((p) => p.key === key); n++) key = `${base}-${n}`;
    const person: Person = { key, name, role, side, ink: ((this.all.length - 1) % 7) + 1 };
    this.all.push(person);
    return person;
  }
  #change(person: Person, given: Partial<Person>): Person {
    const now = { ...person, ...given };
    this.all[this.all.indexOf(person)] = now;
    return now;
  }
}
