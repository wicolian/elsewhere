// How trouble sounds. Every list is one way a day goes wrong; wrong.ts says which is looked for first.
import { flat } from "./text.ts";

const any = (...lists: string[]) => new RegExp(`\\b(?:${lists.join("|")})\\b`);

/** "My son is sick", "think I've got flu". "Visiting Grandad in hospital" is only a visit. */
export const ILL = any(
  "(?:not|isn't|aren't) (?:very |too |so |at all )?well(?! done)|(?:not|isn't|doesn't|don't|didn't) feel(?:ing)? (?:very |too |so |at all )?(?:well|great|good|right)|sick(?! of)|ill|tonsillitis|bronchitis|pneumonia|appendicitis|under the weather|unwell|poorly|fever|flu|temperature|migraine|covid|hungover|concussion|chicken ?pox|norovirus|food poisoning|(?:stomach|tummy) bug",
  "throwing up|threw up|vomiting|been sick|lost my voice|can't get out of bed|coming down with",
  "feel(?:ing|s)? (?:so |really |very |a bit |pretty )?(?:awful|terrible|rough|dreadful|horrible|rubbish|crap|like death)",
  "(?:is|are|am|i'm|been|he's|she's|rushed|taken) (?:in|to) hospital",
  "(?:has|have|had|got|caught|with|i've|he's|she's) (?:got |caught )?(?:a |an )?(?:bad |nasty |awful |terrible |heavy |horrible |streaming )?(?:cold|cough|virus|infection|(?:chest|ear|eye|throat) infection)(?! (?:drink|water|beer|shower|snack|meat|lunch|supper))",
  "(?:stay|stays|staying|stuck|still|is) in bed(?! (?:by|at|until|till))",
);
/** Hurt is a bit less than ill: some people hobble on. */
export const HURT = any(
  "injured|(?:sprained|twisted|broke|broken|pulled|hurt|fractured|tore|strained|cracked|burned|burnt|cut|slipped|threw|thrown|done|put) (?:my|his|her) (?:\\w+ )?(?:arm|leg|foot|ankle|wrist|knee|back|neck|hip|shoulder|toe|finger|hand|ribs?|hamstring)",
  "(?:has|have|had|got|with) (?:got )?a (?:very |really )?(?:bad|sore|dodgy|stiff|broken|sprained|twisted|swollen|trapped) (?:\\w+ )?(?:back|knee|neck|hip|shoulder|ankle|foot|leg|arm|wrist|hand|finger|toe|nerve|rib)",
  "(?:knee|back|neck|hip|shoulder|ankle)(?:'s| is| has)? (?:gone|gave out|given out|gave way|playing up|killing me|out again)",
);
const SCHOOL_WORD = "\\b(?:school|nursery|daycare|kindergarten|preschool|childminder)\\b";
export const SCHOOL = new RegExp(SCHOOL_WORD);
/** The school calls and wants something. "I need to pick up Mia from nursery" is only a plan. */
export const FETCH_NOW = new RegExp(
  `${SCHOOL_WORD}.*\\b(?:wants?|needs?|asked|called|rang|phoned|calling|says?|said)\\b|\\b(?:has|have|must|needs?|wants?) .*\\b(?:pick|collect|fetch)\\w* .*\\b(?:now|asap|right away|immediately)\\b`,
);
export const OFF_SCHOOL = /\b(?:off|home from) (?:school|nursery|daycare|sick)\b/;

export const OVERSLEPT = any(
  "overslept|slept (?:in|through)|(?:woke|got) up (?:so |really |too |way )?late|(?:only |just )+(?:woke|woken|got) up|woke up (?:at|around) \\d+",
);
/** But a late shift is only a shift. */
export const LATE = /\b(?:late(?! shift)|behind|delayed|overslept)\b/;
export const MISSED = /\bmissed (?:the|my|our) (?<what>\w+)/;

const SOMEBODY_ASKED = "(?:asked|asks|asking|wants?|needs?|told|tells|says?|said|making|has|got)";
/** "My boss wants me in at 12", "they've asked me to come in", "I got called in". */
export const CALLED_IN = any(
  `${SOMEBODY_ASKED} (?:me|us) (?:to )?(?:come |be |go |get |start )*(?:in(?!terview| an? .*(?:workshop|meeting|session|review|training))|into work|at work|early|earlier)`,
  "(?:called|asked|told|summoned) (?:to come )?(?:in(?! sick)|into work)",
  `${SOMEBODY_ASKED} (?:if|whether) (?:i|we) (?:can|could|would) (?:start|come in|be in|get in|work)`,
  // "My boss says I start at 7pm"
  `${SOMEBODY_ASKED} (?:that )?(?:i|i'm|me)(?: to| have to| need to| should| must| can|'ve got to| now)* (?:start(?:ing)?|begin|be (?:on|in|there)|(?:now )?on)(?: work| my shift| the shift)?(?= (?:at |from |by )?(?:\\d|noon|midday|half|quarter))`,
  "have to (?:go|come|be) in (?:early|earlier)",
);
const AT_THE_JOB = "(?:at work|at the office|in work|in|here)";
/** "Asked me to stay till 5", "I have to stay an extra hour", "they want me to do a double shift". */
export const STAY_ON = any(
  `${SOMEBODY_ASKED} (?:me|us|i) (?:to |have to |must |should |need to )?(?:stay|work|do|cover)\\b.*(?:until|till|late|later|extra|longer|another|overtime|double)`,
  "(?:asked|told) to (?:stay|work|do|cover)\\b.*(?:until|till|late|later|extra|longer|another|overtime|double)",
  `(?:have|has|got|need) to stay (?:${AT_THE_JOB} )?(?:on|late|later|longer|until|till|an?|another)`,
);

export const MOVED = any(
  "(?:move|push|shift|switch|change) (?:it |back |forward )*(?:to|until|till)|cut|now (?:coming|arriving|starting)|moved|pushed|pulled|brought|bumped|shifted|changed|switched|rescheduled|postponed|(?:it's|is) now|now at|starts?|instead|want|wants|finish\\w*|ends?|let'?s? out|clos(?:es|ing)|next one|rebooked|(?:take|taking|get|getting|catch|catching) the (?=\\d)|(?:can|could|shall) we (?:do|make it|say|try)|how about|what about",
);
export const SOONER_LATER = /\b(?<way>earlier|early|sooner|forward|later|back|late|delayed|behind)\b/;
export const OVER =
  /\b(?:is|are|was|'s|'re) (?:still )?(?:going|running|carrying|dragging) on (?:until|till|til|for)\b|\b(?:runs?|running|goes|going|went|ran) over\b|\boverr[ua]n\w*\b|\b(?:(?:is|are|'s) going to|gonna|will|'ll) (?:go|run|last|carry)(?: on)? (?:until|till|til|for)\b|\blonger\b/;
export const STOPPED = any(
  "cancell?ed|cancels|called off|closed|shut|fell through|falls through|flooded|not happening|burned down|out of order|sold out|no longer|(?<!i'm |we're |am |are )(?:fully|double) booked(?! (?:us|me))|booked (?:up|out|solid)|(?:'s|is|are) off(?=$| then| again| after all| because| as| since)",
);
export const CANT = any(
  "(?:can't|cannot|can not|won't|couldn't|isn't|is not|not) (?:make|come|coming|do|get|pick|be|able|look|take|going|here|happening)",
  "(?:has|have|had|need|needs|going) to cancel|cancell?ing|bailed|dropped out|pulled out|backed out|unavailable|cancell?ed on|no[ -]show|stood me up|(?:hasn't|didn't|not|never) (?:turned|turn|showed|shown|show)(?: up)?",
);
export const HELD = any(
  "stuck (?!in (?:traffic|a jam))|held up|trapped|kept (?:in|at|behind|back|late)|locked out",
);
/** "Jo is busy until 8", but not "I work until 5" or "working until 5": that is a thing in your day. */
export const NOT_FREE =
  /^(?!\s*(?:and |but |so )?(?:i|i'm|i've|we|busy|work|working|teaching|out|away)\b).*\b(?:busy|asleep|teaching|working|works|at work|(?:has|have) to work|away|out|can't|cannot|won't|not|isn't)\b.*\b(?:until|till|til)\b/;
/** "Jo is away" */
export const NOT_THERE =
  /^\s*(?:(?:and|but|so) )?(?!(?:i|i'm|we|it|it's|he|she)\b).*(?:'s| is| are) (?:\w+ )?(?:away|out of town|out(?= sick| today| all day|$)|abroad|travell?ing|busy|unavailable|on holiday|on a trip|overseas|not (?:around|free|available|here|there))\b|\b(?:isn't|aren't|won't be) (?:around|free|available|here|there)\b/;
/** "Power's out, they've sent us home" */
export const SENT_HOME = /\bsent (?:me|us|everyone|everybody|the whole \w+) home\b/;
/** "The call is going to be two hours", not "two hours late" */
export const LASTS =
  /\b(?:going to (?:be|take|last)|gonna (?:be|take|last)|will (?:be|take|last)|'ll (?:be|take|last)|now takes|is now)(?: about| at least| more like)? (?:\d+(?:\.\d)?|an?|half an|one|two|three|four|five)(?: and a half)?[ -]?(?:hours?|hrs?|minutes?|mins?)\b(?! (?:late|later|early|earlier|behind|delay|away|before|after))/;
/** "They can only do 4.30 now" */
export const ONLY_THEN = /^(?:.*, )?(?:he|she|they) can (?:now )?only .*\d/;
const AN_HOUR =
    "(?:\\d|noon\\b|midday\\b|half\\b|quarter\\b|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\\b)",
  BY_THEN = `(?:(?:from|after|until|till|til|before|by|at|around|about) )*${AN_HOUR}`,
  /** What people do together. "Jo can only pick up Leo after 4" is help, and about no agreement. */
  MEETS =
    "(?:talk|speak|chat|call|meet|do|make|come|join|start|be|see|squeeze|fit|take)(?: (?:it|this|that|me|us|you|him|her|them|in|to|there|here|on the phone|a call|the call|(?:lunch|dinner|breakfast|coffee|drinks)|with (?:me|us|you|him|her|them)))*";
/**
 * "Bruno can only talk at 5", "the client is only free after 4", "Bruno can't talk before 2": the hours somebody has for what
 * you do together.
 */
export const ONLY_WHEN = new RegExp(
  [
    `\\b(?:can|could)(?: now)? only(?: now)? (?:${MEETS} )?${BY_THEN}`,
    `\\b(?:can|could)(?: now)? ${MEETS} only ${BY_THEN}`,
    `(?:'s|\\bis|\\bare)(?: now)? only(?: now)? (?:free|available|there|around|in) ${BY_THEN}`,
    `(?:'s|\\bis|\\bare)(?: now)? (?:free|available) (?:only ${BY_THEN}|${BY_THEN}(?::\\d\\d)? only\\b)`,
    `\\bonly (?:has|have) (?:time|a slot|a gap) ${BY_THEN}`,
    `\\b(?:can't|cannot|can not|won't|couldn't) ${MEETS} before ${AN_HOUR}`,
    `\\b(?:can't|cannot|can not) (?:${MEETS} )?(?:at )?${AN_HOUR}\\S*,? (?:but )?only ${BY_THEN}`,
  ].join("|"),
);
/** "I have to be at home from 10 to 2", "I'm stuck at work from 3 to 6". Nobody arrives anywhere. */
export const STAY_IN =
  /^(?:(?:and|but|so|then) )?(?:i |we )?(?:(?:(?:have|need|must|should|got|gotta|to|ve|i've|we've) ?)+(?:be|stay)|(?:i'm|we're|am|are) (?:stuck|needed)) (?:at home|home|in(?= (?:from|between))|(?:at|in) (?:work|the office))\b(?=.*\b(?:from|between)\b.*\d.*(?:\b(?:to|until|till?|and)\b|[-–]).*(?:\d|noon|midday))/;
export const isOnlyThen = (said: string): boolean => ONLY_WHEN.test(flat(said));
/** "The bus never showed up" */
export const NEVER_CAME =
  /\b(?:bus|train|tram|taxi|cab|uber|lift|ferry)(?: has| just)? (?:never|didn't|hasn't|did not|has not|not) (?:show|turn|c[ao]me|arriv)\w*/;
/** "Flight delayed until 8", "my 1 pm wants to move to 3" */
const NEW_HOUR =
  /\bdelayed (?:until|till|to|by)\b.*\d|\bwants? to (?:move|push|change|swap|switch)\b.*\d|\b(?:had|has|needs?|needed|asked) to (?:be )?(?:move|push|shift|change|switch)d? (?:(?:it|this|that|us|me|back|forward) )*(?:to|until|till)\b.*\d/;
/** "They've cut my shift", "swapped with Dan" */
const OTHER_HOURS = /\bcut (?:my|the|our) (?:shift|hours)\b|\bswapped (?:shifts? )?with\b/;
/** "The keys won't be ready until 3", "it won't be done til tomorrow". */
export const NOT_READY =
  /\b(?:won't|can't|don't|doesn't) (?:have|get|finish|let me have) (?:the |my |our |your |it |them )?(?:\p{L}+ )?(?:ready |done )?(?:before|until|till)\b|\b(?:won't|not|isn't|can't) (?:be )?(?:ready|available|done|finished|fixed|open|here|back|arriv\w*|deliver\w*)\b|\p{L} (?:is |are |only )?not (?:before|until|till)\b/u;
/** "I don't get the keys until 11", "we only get the keys at noon", "can't get into the flat till 10" */
export const NO_KEYS =
  /\b(?:(?:don't|won't|can't|not|only|now) (?:\w+ )?(?:get|getting|have|pick up|collect|given) (?:the |my |our )?(?:new )?keys|keys (?:only|aren't|won't|are not|not|now)|(?:can't|won't|only|not) (?:be able to )?(?:get|move|let) (?:us |me )?in(?:to (?:the |my |our )?(?:new )?(?:flat|house|place|home|apartment|studio|office))?)\b.*\d/;
/** What people have made, mended or put aside for them, and then have to go and get. */
export const FETCHABLE =
  "car|van|bike|motorbike|scooter|truck|prescriptions?|medicines?|medication|meds|tablets|cakes?|flowers|bouquets?|suits?|dress|shoes|glasses|keys?|parcels?|packages?|laptop|phone|tablet|watch|ring|photos|prints|passports?|dry cleaning|laundry|tyres|tires|costumes?|curtains|order";
export const IS_READY = "(?:'s|'ll be|'re| is| are| will be| won'?t be| isn'?t| aren'?t| can'?t be)";
/** "My prescription is ready after 5": bad news or not, somebody has to go there then. */
export const READY_AT = new RegExp(
  `\\b(?:${FETCHABLE})${IS_READY} (?:only |now |just )*(?:ready|done|finished|fixed)(?: for (?:collection|pick-?up))?(?: only)? (?:at|after|from|by|around|about) (?:\\d|noon|midday|half|quarter|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`,
);
/** "He's ready at 11", "Rufus will be ready from 4": whoever was going to fetch him goes then. */
export const READY_THEN = new RegExp(
  `${IS_READY} (?:only |now |just )*(?:ready|done|finished)(?: for (?:collection|pick-?up))? (?:at|after|from|by|around|about) ${AN_HOUR}`,
);
/** "So I start at 4 now", and that is about the work they told us of. */
export const START_NOW =
  /\bi (?:now )?(?:start|begin|finish)(?: work| my shift)? (?:at )?\d\S*(?: ?[ap]m)? (?:now|instead)\b/;
/** "My brother's car broke down": that is his way, and not yours. */
export const THEIR_RIDE = new RegExp(
  `(?<who>(?:my |our )?[\\p{L}-]+)'s (?:car|van|bike|motorbike|scooter|engine)(?:'s| is| has| was| just| got)* (?:broke\\w*|won't start|died|dead|flat|stolen|towed|at the garage|in the garage|gone)`,
  "u",
);
export const ANOTHER_DAY =
  /\b(?:tomorrow|next week|next month|days?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/;

export const RIDE =
  /\b(?:car|van|motor|engine|bike(?! lock)|motorbike|scooter|buse?s?|trains?|tube|metro|underground|subway|trams?|traffic|roads?|motorway|highway|expressway|bridge|signal|[am]\d{1,3}|driver|drive|driving|getting (?:around|anywhere)|everything)\b/;
/** Whoever says how late they are, or how late the one train is that they are on. */
export const LATE_BY_RIDE =
  /\b(?:trains?|bus(?:es)?|tube|metro|tram|car|traffic|roads?|motorway|ferry|coach|bike|everything)\b.*\b(?:i|i'm|i'll|we|we're|we'll|me|us|gonna be|going to be)\b[^,]*\blate\b|\b(?:my|the|our) (?:train|bus|coach|tram|ferry)(?:'s| is| was| got| has been| just| now| running| going to be| gonna be)* (?:[^,]*\blate|delayed|[^,]*\bbehind)\b/;
export const RIDE_TROUBLE = any(
  "locked (?:my|our|the) (?:car )?keys in(?:side)?|won't start|broke\\w*|died|dead|flat|stolen|towed|strike|not running|isn't running|aren't running|no|cancell?ed|jam|jammed|awful|terrible|closed|slow|longer|twice|double|takes?|snow\\w*|flood\\w*|suspended",
  "failures?|faults?|(?:minute|min|hour|long|big|huge|major|severe) delays|mess|chaos|nightmare|down|on leave|off (?:today|sick)|taken|took|has the|won't be ready|stuck in",
);
/** Enough to know that getting around is the trouble, before anything else was said. */
const NO_RIDE = any(
  "signal (?:failure|fault|problem)s?|(?:minute|min|hour|long|big|huge|major|severe) delays|locked (?:my|our|the) (?:car )?keys in(?:side)?|won't start|broke\\w*|died|dead|flat|stolen|towed|strike|twice|not running|isn't running|aren't running|a mess|chaos|nightmare|on leave|suspended|closed|(?:taken|took|has|got|needs) (?:the|my|our) (?:car|van|bike)",
);
const SERVICE =
  "(?:trains|buses|coaches|trams|ferries|boats|flights|planes|tube|metro|underground|subway|airport|airports)";
/** "No trains today", "all flights are cancelled", "the tube is down". Not "my train is cancelled", which is only one of them. */
export const NO_SERVICE = any(
  `(?:no|zero) (?:more )?(?:${SERVICE}|train|bus|tram|ferry)`,
  `${SERVICE}(?: is| are|'s|'re| have been| got)(?: all| still| completely)* (?:down|off|out|shut|closed|suspended|grounded|cancell?ed|stopped|not (?:running|going|flying|working))`,
  `(?:all|every) (?:the |of the )?${SERVICE} (?:down|off|cancell?ed|grounded)`,
  `${SERVICE} (?:aren't|isn't|won't be|have stopped) (?:running|going|flying|working)`,
  "(?:train|bus|tram|tube|metro|rail|ferry|airport|air traffic(?: control)?) (?:drivers? )?strikes?",
);
const VEHICLE = "(?:car|van|truck|bike|motorbike|moped|scooter)";
/** Nothing wrong with the car, but nobody can drive it. */
export const NO_DRIVING = new RegExp(
  "\\b(?:i|we|i'm|we're)(?: am| are)? (?:can't|cannot|mustn't|shouldn't|won't be able to|(?:not|never) (?:safe|allowed|fit|able|meant|supposed) to) drive(?= (?:today|until|till|this|for|at|all|now|tonight|anywhere|anything|myself|so|and|because)\\b|$)",
);
const NO_WHEELS = any(
  "punctured?|(?:flat|burst|blown) (?:tyres?|tires?)|(?:tyres?|tires?) (?:is |are |has |have |just |went |got )*(?:flat|burst|blew|gone|slashed)",
  `${VEHICLE}(?:'s| is| still| has been|'s still)* in the shop|(?:broke|broken|breaking) down on|(?:i|we|i've|we've) (?:just |have )*(?:broke|broken) down`,
  `(?:stole|took|clamped|towed|crashed|hit|totall?ed|wrecked) (?:my|our|the) ${VEHICLE}|${VEHICLE} (?:keys|(?:is |was |has |got |been |just )+(?:gone|clamped|crashed|totall?ed|vandali[sz]ed|broken into))`,
  `(?:don't|can't|shouldn't|not (?:safe|allowed|fit) to) drive (?:it|the ${VEHICLE})|making a (?:funny|weird|strange|horrible) noise`,
  `(?:out of|no) (?:petrol|gas|fuel|diesel)|(?:no|without (?:a|the|my|our)) ${VEHICLE}(?= (?:until|till|today|tomorrow|this|for|all|now|and|so)\\b|$)`,
  NO_DRIVING.source,
  "lost my (?:driving )?licen[cs]e",
  // "My husband's got the car today". Whoever has got it themselves can drive.
  `(?:'s|\\bhas) (?:got|borrowed|taken|took|nicked) (?:the|my|our) ${VEHICLE}|\\bneeds (?:the|my|our) ${VEHICLE} (?:today|this|for|until|till|all)`,
);
const FIXING = /^(?:(?:get|got to|need to) )?(?:fix|change|repair|mend)\b|\b(?:repair|fixed)\b/,
  HAS_A_BATTERY =
    /\b(?:phone|laptop|tablet|ipad|watch|computer|remote|camera|headphones?|alarm|keyboard|mouse)\b/;
/** The car or the bike is gone, also when nobody says "car": a flat tyre, a dead battery. A phone has a battery too. */
export const isStranded = (said: string): boolean =>
  !FIXING.test(said) &&
  (NO_WHEELS.test(said) ||
    (/\bbattery\b/.test(said) && /\b(?:flat|dead|died|gone)\b/.test(said) && !HAS_A_BATTERY.test(said)));
const WHEELS = /\b(?:car|van|motor|engine|bike|motorbike|scooter)\b/,
  SHARED = /\b(?:buse?s?|trains?|tube|metro|trams?|traffic|roads?|motorway|highway|bridge|driver)\b/,
  NO_USE = any(
    "won't start|broke\\w*|died|dead|flat|stolen|towed|not running|isn't running|down|taken|took|has the|won't be ready|(?:needs|got) (?:the|my|our)",
  );
/** What they drive themselves is of no use today. A strike or a jam is no such thing: a taxi stands in the same queue. */
export const hasNoWheels = (said: string): boolean =>
  isStranded(said) || IN_REPAIR.test(said) || (WHEELS.test(said) && NO_USE.test(said) && !SHARED.test(said));
/** "It's at the repair shop": people only say that about what they drive. */
export const IN_REPAIR =
  /(?:\bis|'s|\bstill) (?:at|in|with) (?:the )?(?:garage|mechanics?|repair shop|body shop|workshop)\b/;
export const ON_THE_ROAD =
  /\b(?:accident|crash|pile-?up|roadworks?|road works?|diversions?|lorry|breakdown|jack-?knifed)\b.*\b(?:road|motorway|highway|bridge|tunnel|way|[am]\d{1,3}|street|roundabout)\b|\b(?:roads?|motorway|highway|bridge|tunnel)(?:'s| is| are) (?:all )?(?:shut|closed|blocked|jammed|packed|flooded)\b/;
export const WEATHER =
  /\b(?:strike|snow(?:ing|ed)?|storm|blizzard|traffic (?:is|jam)|stuck in (?:traffic|a jam))\b/;

/** "Rob is stuck in traffic", "her flight is delayed": whoever is on the way comes later. */
export const ON_THE_WAY = any(
  "stuck in (?:traffic|a (?:traffic )?jam)|(?:stuck|held up) on (?:the|a) \\w+|(?:flight|train|bus|plane|cab|taxi|uber)(?:'s| is| was| got| has been| running)* (?:(?:about |half )?(?:an|\\d+) (?:hours?|hrs?|minutes?|mins?) )?(?:delayed|late|stuck)|held up|running (?:a bit |very |really )?late|caught in traffic",
);

/** "The plumber says he comes at 2", "the gas man just texted he's coming at 2." */
export const SAYS_WHEN =
  /\b(?:says?|said|texted|rang|called|messaged|emailed|phoned) (?:to say )?(?:that )?(?:he|she|it|they)(?:'s|'ll|'re| will| is| are| can| won't)? (?:only |now )?(?:be |here |there |come|comes|coming|arriv\w*|start\w*)\b.*\d/;
/** "The next one gets me in for 10", "I'll be there by half 11" */
export const THERE_AT =
  /\b(?:gets?|getting|brings?|has) me (?:in|there|home|back|to \w+)\b.*\d|\bi(?:'ll| will) (?:only |now )*(?:be|get) (?:in|there) (?:at|by|for|around|until|till)\b.*\d/;
/** "Can't leave until the plumber has been" */
export const WAITING_FOR =
  /\b(?:until|till) (?:the |my |our )?[\p{L}' ]+? (?:has|have|is|are) (?:been|come|here|gone|done|finished|left|arrived)\b/u;
/** "The appointment hasn't started yet" */
export const NOT_STARTED = /\b(?:hasn't|haven't|not|has not) (?:even )?(?:started|begun)\b/;
/** Something broke, and only they know what that does to their day. */
const BROKE = any(
  "failed|(?:going to|gonna|will|it'll) (?:rain|snow|pour)|rain(?:s|ing)? all|broke|broken|broken down|died|smashed|burst|leaking|leaked|stolen|power cut|power(?:'s| is) (?:out|off|down)|no (?:power|water|internet|wifi|electricity|sleep)|won't stop|locked out|pouring|(?:chucking|tipping|bucketing|hammering) (?:it )?down|raining|lost (?:my|the|our)|on fire|overnight",
);
/** "Delivery comes at 3 now", "the lesson is at 4 now" */
export const THEN_NOW =
  /\b(?:at|for|until|till|from) \d[\d:.]*(?: ?[ap]m)? (?:now|instead|already|after all)$/;
/** "My manager needs me at 2 instead of 5": whatever was at five is at two. */
export const NOT_THEN =
  /\b(?:needs?|wants?|asked|asks|expects?|put|moved|has|have) .*\b(?:at|to|from|in|by) \d[\d:.]*(?: ?[ap]m)? (?:instead of|rather than|and not) (?:at |from )?\d[\d:.]*(?: ?[ap]m)?\W*$/;
/** "The restaurant is full, only a table at 9": what is left is the new hour. */
export const ONLY_LEFT = new RegExp(
  `\\bonly (?:(?:a|one|the|had|have|has|got) )*(?:table|slot|space|place|seats?|appointment|gap|opening|thing)s?(?: left| free| available)* (?:is |was )?(?:at |for |from )?${AN_HOUR}`,
);
/** "Lunch has to be at 1", "dinner needs to be earlier, 5:30", "now 4:30" */
export const HAS_TO_BE = new RegExp(
  `\\b(?:has|have|needs?|had|must|got)(?: to)? be (?:moved |done |over )?(?:at |to |earlier|later|sooner)\\W*(?:at |by |to )?${AN_HOUR}|^(?!(?:i|we)\\b).*\\bnow (?:at )?\\d[\\d:.]*(?: ?[ap]m)?$|\\basked (?:if|whether) we (?:can|could) (?:do|make it|meet|say|have it)(?: at)? ${AN_HOUR}|\\b(?:has|have|had|needs?) to (?:push|move|shift|bump) (?:me|us|it) (?:back )?to ${AN_HOUR}`,
);
/** "My boss needs me until 3", "can't leave work before 1", "work won't be done before 1:30": it ends then. */
export const NOT_OUT_BEFORE = new RegExp(
  `\\b(?:needs?|wants?|has|have|keeping|keeps) (?:me|us) (?:here |there |in |at work |at the office )?(?:until|till|til) ${AN_HOUR}|\\b(?:can't|cannot|won't|not) (?:be able to )?(?:leave|get out of|get away from|be out of|be done (?:at|with)|finish|get off) ?(?:work|the office|here|my shift|the shift)? ?(?:before|until|till|til) ${AN_HOUR}|\\b(?:runn?(?:s|ing)|going|goes) over\\b.*\\b(?:done|over|out|finished) (?:before|until|till|til|by|at) ${AN_HOUR}`,
);
/** "No school today", "the teachers are on strike" */
export const NO_SCHOOL =
  /\b(?:school|nursery|daycare|kindergarten|preschool|childminder) (?:won't|can't|will not|cannot|refuses? to) (?:take|have|let) (?:her|him|them|\p{L}+)(?: in| back)?(?! (?:until|till|before|at|after)\b)|\bno (?:school|nursery|daycare|kindergarten|preschool)(?: today| now| this)?\b|\bteachers?(?:'s|'| are| is|'re)? (?:all )?(?:on )?(?:strike|striking)\b/u;
/** "The vet can see us at 11:30" */
export const SEES_US = new RegExp(
  `(?<who>vet|doctor|dentist|gp|physio|optician|hospital|clinic|nurse|specialist)(?:'s| has| is)? (?:can|could|will|'ll) (?:only |now )?(?:see|fit|squeeze|take|do) (?:us|me|him|her|them|it)(?: in)?(?: at| from| around)? ${AN_HOUR}`,
);
/** "Mum fell and needs me at 4": somebody wants you there, and says no more. */
export const NEEDS_ME = new RegExp(
  `\\b(?:needs?|wants?) (?:me|us) (?:there |to come |to be there |over )?(?:at|from|by) ${AN_HOUR}|\\b(?:hospital|a&e|clinic)\\b.*\\bi (?:want|need|have|'ve got) to (?:be|go|get) (?:there|with \\w+|in) (?:at|from|by) ${AN_HOUR}`,
);
/** "Leo has a half day, pick up at 12:30" */
export const HALF_DAY = /\b(?:half[- ]day|early (?:finish|pick-?up|closing|dismissal))\b/;
/** "Leo's out at 2:30": of school. */
export const CHILD_OUT = new RegExp(
  `(?:'s| is| are| gets?| comes?| will be) (?:out|done|finished)(?: of school)? (?:at|by|from) ${AN_HOUR}`,
);
/** "Anton took an earlier train" */
export const OTHER_RIDE =
  /\b(?:took|takes?|taking|got|gets|getting|caught|catching|is on|'s on) (?:an|the|a) (?:earlier|later|next|other|different|slower|faster) (?:train|bus|flight|plane|ferry|coach|one)\b/;
/** "My boss wants me on a call at 3:15" */
export const WANTS_ME = new RegExp(
  `\\b(?:wants?|needs?|asked for|expects?|has|have) (?:me|us) (?:to (?:be |join |come |do )?)?(?:on|in|at|for|to)? ?(?:a |an |the )?(?:[\\w-]+ ){0,3}?(?<what>call|video call|office|meeting|review|interview|briefing|presentation|demo|workshop|training session|training|session|course|conference|offsite|handover|inspection)\\b.*${AN_HOUR}`,
);
/** "Dad has to go to the hospital at 2 and needs me with him" */
export const NEEDS_A_LIFT = new RegExp(
  `(?<who>(?:my |our )?[\\p{L}-]+) (?:has|needs|have|had|got) (?:got )?to (?:go|be|get|be taken|be driven) (?:to|at|in) (?:the |a |his |her |their )?(?<where>hospital|clinic|doctor'?s?|gp|dentist|optician|airport|station|vet|emergency room|a&e)\\b.*${AN_HOUR}.*\\b(?:me|us|i|we)\\b`,
  "u",
);
/** "Nadia can't make 8, she can do 9" */
export const CAN_THEN = new RegExp(
  `\\b(?:can't|cannot|can not|won't)\\b.*\\d.*\\b(?:he|she|they) (?:can|could) (?:only |now )?(?:do|make|come|be there|be here|meet)(?: at| it at| from| it by)? ${AN_HOUR}`,
);
const NEW_HOURS =
  /\b(?:hours?|minutes?|mins?) (?:earlier|early|later|late|sooner)\b|\bdelayed (?:by )?\d|(?:\bis|'s) now (?:at )?\d/;
const HAS_TIME = /\d|\b(?:noon|midday|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/;

/** Also bad news. Most of it no plan can mend, and still nobody wants to say it and hear nothing back. */
const MISHAP = any(
  "(?:can't|couldn't|cannot) find (?:my|the|our)|(?:lost|forgot|forgotten|misplaced) (?:my|our)|left (?:my|our) [\\p{L} ]+ (?:at|in|on)",
  "(?:is|are|'s|'re|has|have) (?:gone|dead|smashed|cracked|frozen|missing|jammed|ruined|stuck)|(?:not|isn't|aren't|doesn't|don't|won't|stopped) (?:turn(?:ing)? on|charg(?:e|ing)|load(?:ing)?|print(?:ing)?|work(?:ing)?(?= *$| any ?more| again))",
  "snapped(?= *$| off| in (?:half|two))|(?<!traffic )jammed(?= *$)|knocked over|to the wrong (?:house|address|person|place|people)|wiped(?= *$)|ate (?:half )?(?:my|the) (?:lunch|breakfast|sandwich|dinner)|locked (?:my|our|the) (?:car )?keys in|came out (?:pink|ruined|shrunk)|spill?ed|spilt|crashed|got hacked|had a fall|fell(?= *$| over| down| off| ill)|swallowed|ate (?:the |my |some |a )?(?:chocolate|sock|homework)",
  "(?:power|electricity|internet|wifi|wi-fi|heating|water|gas|signal)(?:'s| is| has been)? (?:out|off|gone|cut)|got a (?:parking |speeding )?(?:ticket|fine)",
  "(?<!lunch |lunches |bags? )packed in(?= *$| and| again| overnight)|conked out|packed up(?= *$)|on the blink|given up the ghost|locked (?:myself|ourselves|himself|herself) out|(?:gas|water|oil) leak|leak (?:under|in|from|behind|through)|(?:dripping|pouring|coming) through the (?:ceiling|roof|floor|wall)|(?:sink|toilet|loo|drain|pipe)(?:'s| is| are) (?:blocked|clogged|overflowing)|blocked (?:sink|toilet|loo|drain)|no (?:hot water|heating|gas)",
  "up all night|slept (?:so |really |very )?(?:badly|terribly|awfully)|(?:barely|hardly|didn't) (?:slept|sleep)|ran out of|(?:wifi|wi-fi|internet|network|server|website|site|system)(?:'s| is)? down",
);
/** "The demo laptop is at the office", and they are not. */
const LEFT_BEHIND =
  /^(?:and |but |so )?(?:(?:my|the|our) )(?:[\p{L}-]+ )?(?:laptop|phone|charger|keys?|wallet|purse|passport|glasses|suit|dress|ticket|tickets|badge|bag|notes|slides|camera|kit|tools|prototype|samples?)(?:'s| is| are|'re) (?:still )?(?:at|in|on|with) \S/u;
/** "My boss wants the report today". With an hour it is a thing to do, and by when. */
const BY_AN_HOUR =
  /\b(?:by|before|than) (?:\d|noon|midday|half|quarter|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)/;
const WANTED_NOW =
  /\b(?:boss|manager|client|customer|landlord|professor|prof) (?:now |just |suddenly )*(?:wants|needs|asked for) (?:the|a|an|my) .*\b(?:by|before|today|now|asap)\b/;

const SOMEBODY =
  "(?:i|we|he|she|it|they|nobody|no one|somebody|someone|everybody|everyone|(?:(?:my|the|our|your|his|her|one|two|three|both|all) )?[\\p{L}'-]+(?: [\\p{L}'-]+)?)";
const HAPPENS =
  "(?:won't|can't|cannot|couldn't|isn't|aren't|doesn't|don't|didn't|hasn't|haven't|wasn't|never|keeps?|got|went|left|lost|broke|fell|ran|threw|tore|bit|hit|stole|froze|blew|burst|smells?|hurts?|aches?|leaks?|feels?|forgot|(?:'s|is|are|was|were|has|have) (?:\\w+ )?(?:down|out|gone|late|ill|sick|sad|angry|upset|wet|empty|full|wrong|\\w{3,}(?:ed|en|ing))|[a-z]{2,}ed|(?:has|have|got) (?:no|a (?:\\w+ )?(?:\\w*ache|rash|cough|cold|infection|nosebleed)))";
const STATEMENT = new RegExp(`^(?:(?:and|but|so) )?(?:${SOMEBODY} )??${HAPPENS}(?![\\p{L}'])`, "u"),
  /** Said of a plan, or of a day on which all is well. */
  NO_TROUBLE =
    /\b(?:need|needs|want|have to|has to|got to|going to|can't (?:move|be moved|miss|wait)|don't (?:move|ask|want|forget|need)|booked|planned|invited|promised|excited|fine|good|great)\b/;
/** "Nobody turned up", "my code won't run": it happened. No list knows every trouble, and nobody plans one. */
export const isMishap = (said: string): boolean => STATEMENT.test(said) && !NO_TROUBLE.test(said);
const WITH_SUBJECT = new RegExp(`^(?!(?:he|she|it|they|i|we)\\b)${SOMEBODY} ${HAPPENS}(?![\\p{L}'])`, "u");
/** The same, about somebody or something new. */
export const isNewMishap = (said: string): boolean => isMishap(said) && WITH_SUBJECT.test(said);

/** Does this sound like something went wrong, and not like one more thing to do? */
export const soundsWrong = (said: string): boolean =>
  [
    ILL,
    HURT,
    OFF_SCHOOL,
    OVERSLEPT,
    CALLED_IN,
    STAY_ON,
    NOT_FREE,
    NOT_READY,
    READY_AT,
    STOPPED,
    CANT,
    HELD,
    SAYS_WHEN,
    FETCH_NOW,
    WEATHER,
    OVER,
    NEW_HOURS,
    IN_REPAIR,
    MISSED,
    NOT_STARTED,
    SENT_HOME,
    LASTS,
    ONLY_THEN,
    NEVER_CAME,
    OTHER_HOURS,
    NEW_HOUR,
    BROKE,
    MISHAP,
    LEFT_BEHIND,
    THEN_NOW,
    NOT_THEN,
    ONLY_LEFT,
    HALF_DAY,
    HAS_TO_BE,
    NOT_OUT_BEFORE,
    NO_SCHOOL,
    NEEDS_ME,
    SEES_US,
    ON_THE_ROAD,
    OTHER_RIDE,
    WANTS_ME,
    NEEDS_A_LIFT,
  ].some((sound) => sound.test(said)) ||
  (RIDE.test(said) && NO_RIDE.test(said)) ||
  (WANTED_NOW.test(said) && !BY_AN_HOUR.test(said)) ||
  NO_KEYS.test(said) ||
  isStranded(said) ||
  NO_SERVICE.test(said) ||
  (LATE.test(said) && /\b(?:running|i'm|is|are|be|was|been|by)\b/.test(said)) ||
  /\b(?:moved|pushed|pulled|brought forward|bumped|rescheduled|postponed)\b/.test(said) ||
  (/\b(?:instead|changed|switched|shifted)\b/.test(said) && HAS_TIME.test(said)) ||
  READY_THEN.test(said) ||
  START_NOW.test(said) ||
  THEIR_RIDE.test(said) ||
  (SCHOOL.test(said) && /\b(?:finish\w*|clos\w*|let'?s out|ends) (?:early )?(?:at )?\b/.test(said));

/** "Lecture already missed": over before the day began, so there is nothing left to save. */
export const IS_OVER =
  /\b(?:already missed|missed (?:it|that)|already (?:done|over|happened)|ended|been and gone)\b/;
