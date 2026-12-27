// Not every sentence is about a thing to do. People say hello, complain, and tell you what kind of day it is.
// Nobody has to be asked "what time is it?" about those.

const DAY =
  "(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun|it|this|that|the day|my day|the plan|my plan|morning|this morning)";
const MOOD =
  "(?:mad|crazy|insane|busy|hectic|packed|full(?: on)?|chaos|chaotic|manic|mental|tight|long|big|quiet|easy|normal|nuts|bonkers|a mess|a lot|a nightmare|tough|hard|rough|bad|awful|terrible|annoying|stressful|weird|good|great|fine|ok|okay|special|different)";
const HOW =
  "(?:a bit|a bit of|a|an|so|very|really|pretty|quite|kind of|just|already|gonna be|going to be|totally|absolutely|too)";

const TALK: readonly RegExp[] = [
  // Words that only hold others together
  "(?:(?:and|then|so|but|also|plus|straight|right|just|after|that|next|now|later|before)\\s?)+",
  // Hello, thanks, and thinking aloud
  "hi|hello|hey|hiya|good morning|morning|ok|okay|so|right|well|anyway|thanks?|thank you|cheers|sorry|yes|no|yeah|nope|sure|absolutely|definitely|please|help|please help|help me|can you help(?: me)?|any ideas|what now|what do i do|what should i do|(?:(?:i|we) )?(?:need|could use) (?:some |a bit of )?(?:help|someone|somebody|a hand)(?: to help)?(?: (?:with|from) .+)?|(?:not sure|don't know|no idea) what to do|(?:i )?(?:don't know|dunno|have no idea)|not sure|i'm not sure|no idea|no clue",
  "heute|aujourd'hui|hoy|oggi|hoje|vandaag|ugh+|argh+|oh no|oh god|omg|typical|of course|great|brilliant|perfect|lovely|just my luck|what a (?:day|morning|week|mess|nightmare)|(?:i )?can't believe (?:it|this)|wish me luck|fingers crossed|not (?:at |by )?\\d[\\d ]*(?:am|pm)?|as (?:usual|always)|for once|long story",
  "(?:that|it|this) changes nothing",
  "(?:which|that|it|this)(?:'s| is| was| will be) (?:so |really |very |a bit |just |quite )?(?:annoying|fun|fine|ok|okay|good|great|nice|a pain|important|a big deal|the big one|the main thing|not ideal|typical)",
  "(?:i'm |i am |feeling )?(?:so |very |really |already |a bit )*(?:tired|exhausted|knackered|stressed|nervous|excited|panicking|hungry)(?: already| today)?",
  // What there is no more of
  "(?:then |and )?(?:nothing(?: much| else| really| more)?|the usual|usual stuff|that's (?:it|all|everything|my day|the day|the plan)|that is (?:it|all)|all|done|free|free after that|i'm free|then i'm (?:free|done)|not much(?: else)?|(?:the )?(?:morning|afternoon|evening|rest)(?: of the day)?(?: is|'s)? (?:free|off|empty|clear|open)|home|then home|bed|then bed)(?: today| tomorrow| for today| from me)?",
  // What kind of day it is
  `(?:so |ok |and )?${DAY}(?:'s| is| was| will be| looks| was (?:meant|supposed) to be)?(?: ${HOW})*(?: ${MOOD})?(?: one| day)?(?: today)?`,
  `(?:${HOW} )*${MOOD} (?:one|day|morning|week)(?: today| ahead| tomorrow)?`,
  `(?:here's|here is|this is|so|ok) (?:my|the) (?:day|plan|schedule|list|today)(?: for today| for tomorrow| today| tomorrow)?|(?:my|the|${DAY}) (?:day|plan|schedule|list|to do list|to-do list|diary)(?: for)?(?: today| tomorrow)?|(?:today|tomorrow) i(?:'ve got| have|'ve)?|(?:i've got|i have|got) (?:a lot|loads|so much|lots)(?: on| to do)?(?: today)?|todo|to do|day off|(?:it's )?my day off`,
  // Why it is a special one. Dinner at 8 is the plan, "Sam's birthday" the reason for it.
  "(?:it's |it is |today is |because it's )?(?:(?:my|our|the|his|her) )?(?:(?:my|our|the|his|her|[\\p{L}]+(?:'s|s)?) )?(?:\\p{L}+(?:'s) )?(?:\\d+(?:st|nd|rd|th) )?(?:birthday|b-day|anniversary|wedding|wedding day|big day|moving day|graduation day|name day|first day(?: back)?(?: at \\p{L}+)?|last day(?: at \\p{L}+)?)(?: today| tomorrow)?",
  "(?:it's |it is |today is )?(?:a |the |my |our )?(?:baker[ys]?|baking|market|delivery|launch|deadline|exam|double shift|shop|cafe|office|work|school|show|race|travel) day(?: today| tomorrow)?",
  "(?:i'm |we're |i am |we are )?(?:moving house|moving|moving flat|getting married)(?: today| tomorrow)?|(?:it's )?(?:christmas|xmas|new year's eve|easter|eid|diwali|halloween|valentine's day)(?: day| eve)?(?: today)?",
  // "Investor moved the call to 4. Same time as the demo!"
  "(?:(?:that's|that is|which is|it's|and that's|at) )?(?:exactly )?(?:the )?same time as (?:the |my |our )?[\\p{L} ]{2,30}",
  "(?:the |my )?(?:original )?plan (?:was|is|for the day)(?: to)?",
  // Who they are. The day comes after it: "I run a bakery. Dough at 5, open at 8."
  "(?:(?:so|well|hi|hello|ok) )?(?:i|we)(?: want to| also| just)? (?:run|own|have|manage|keep|work (?:in|at|for))(?: and (?:run|own))? (?:a|an|my own|our own|this|the)(?: \\p{L}+){0,2} (?:baker[ys]|cafe|café|shop|store|salon|restaurant|bar|pub|studio|kitchen|business|company|farm|nursery|hotel|b&b|clinic|practice|garage|florist|deli|food truck|market stall|stall|gym|school|agency)(?: in \\p{L}+)?",
  "(?:(?:so|well|hi|hello|ok) )?(?:i'm|i am|we're|we are) (?:a|an|the) (?!bit\\b|little\\b|lot\\b|few\\b)(?:\\p{L}+ ){0,2}(?:\\p{L}{2,}(?:er|or|ist|ian)|nurse|midwife|chef|cook|student|mum|mom|dad|parent|boss|vet|gp|temp|pa|freelance)s?(?: (?:with|at|in|for|of) .{0,30})?",
  "(?:i've got|i have|we have|we've got|got) (?:a|an|one|two|three|four|five|\\d) (?:small |little |young )?(?:kids?|children|boys?|girls?|sons?|daughters?|toddlers?|teenagers?|dogs?|cats?)",
].map((said) => new RegExp(`^(?:${said})?$`, "u"));

/** Words that need no answer and no question. */
export const isTalk = (said: string): boolean => {
  const words = said
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' -]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return TALK.some((talk) => talk.test(words));
};

const CITY =
  "amsterdam|athens|atlanta|auckland|austin|bangalore|bengaluru|bangkok|barcelona|beijing|berlin|bogot[aá]|boston|brisbane|brussels|bucharest|budapest|buenos aires|cairo|cape town|chennai|chicago|copenhagen|dallas|delhi|new delhi|denver|dubai|dublin|edinburgh|glasgow|hamburg|hanoi|helsinki|hong kong|houston|hyderabad|istanbul|jakarta|johannesburg|karachi|kolkata|kuala lumpur|kyiv|lagos|lima|lisbon|london|los angeles|madrid|manchester|manila|melbourne|mexico city|miami|milan|montreal|moscow|mumbai|munich|nairobi|new york|nyc|osaka|oslo|paris|philadelphia|portland|prague|pune|rio(?: de janeiro)?|rome|san francisco|santiago|s[aã]o paulo|seattle|seoul|shanghai|singapore|stockholm|sydney|taipei|tel aviv|tokyo|toronto|vancouver|vienna|warsaw|washington|wellington|zurich";
/** "Berlin", and then the day under it. "Paris 8 breakfast" as well, and not "London 9 to 5" or "Paris 14:32". */
const PLACE = new RegExp(
    `^\\s*(?:(?:hi|hello|hey)[ ,]+)?(?:in |from )?(?:${CITY})(?:(?: here)?(?=\\s*(?:[:.!]\\s|\\n))|(?=, ?\\d)|(?= \\d{1,2}(?:[:.]\\d\\d)? (?!to\\b|til|until|am\\b|pm\\b)\\p{L}))`,
    "iu",
  ),
  /** "Mom of 3." has no three o'clock in it. */
  PARENT =
    /^\s*(?:(?:hi|hello|hey)[ ,]+)?(?:i'm |im |i am )?(?:an? )?(?:single |busy |working )?(?:mom|mum|dad|mother|father|parent) (?:of|to) (?:\d|two|three|four|five|six|twins|triplets)(?=\s*[.,:;!\n])/iu,
  /** "Pooja here." and "Delhi student here." */
  SOMEBODY =
    /^\s*(?:(?:hi|hello|hey)[ ,]+)?(?!(?:he|she|they|who|not|work|back)\b)\p{L}+(?: \p{L}+){0,2} here(?=\s*(?:[.,:!\n]|- ))/iu;

/** The text without who and where they are. Everything else stays where it is. */
export const withoutOpening = (text: string): string => {
  const [said = ""] = PLACE.exec(text) ?? PARENT.exec(text) ?? SOMEBODY.exec(text) ?? [];
  return said ? " ".repeat(said.length) + text.slice(said.length) : text;
};
