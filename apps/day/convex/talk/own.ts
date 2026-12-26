// How a planner says something in talk: first one short line that is its own, and then the facts. The line is picked by what
// became of what they asked for. No model writes it, so it is there at once and claims nothing.
import { measure, nameThing, upper } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import { ALOUD_CHARS } from "../sizes";
import { CAST } from "./cast";
import type { Self } from "./cast";
import { LOST } from "./aloud";
import { SO } from "./job";
import type { Did } from "./job";
import { flat, thingsIn } from "./plain";

type Chat = "would" | "who" | "hello" | "thanks" | "toy";
/** The whole of what they say, but for a word around it. "Who are you asking?" is about the plan. */
const AROUND = String.raw`(?:(?:hey|hi|ok|okay|so|and|but|well|wait|sorry|please|then|now|really|actually)[, ]+)*`;
const whole = (what: string) => new RegExp(`^${AROUND}(?:${what})[\\s?!.]*$`);
const CHATS: [Chat, RegExp][] = [
  [
    "toy",
    whole(
      String.raw`(?:are|r) (?:you|u) (?:just |really |actually )?(?:an? |some )?(?:real|human|person|real (?:person|human|one)|robot|bot|ai|a\.i\.|machine|computer|toy|alive|chat ?bot|chatgpt|fake)(?: or (?:an? )?[a-z ]+)?|is this (?:an? )?(?:real person|robot|bot|ai|human)|am i (?:talking|speaking) (?:to|with) (?:an? )?(?:real person|person|human|robot|bot|ai|machine)`,
    ),
  ],
  [
    "who",
    whole(
      String.raw`who (?:are|r) (?:you|u)|who is this|what are you|what(?:'s| is) your name|tell me about yourself|introduce yourself`,
    ),
  ],
  [
    "would",
    whole(
      String.raw`what (?:would|do) you (?:do|think|suggest|recommend|say)(?: about (?:it|this|that))?|what(?:'s| is) your (?:advice|opinion|idea)|what would you do (?:here|today|if you were me|in my place)`,
    ),
  ],
  [
    "hello",
    whole(
      String.raw`hey|hi|hello|good (?:morning|afternoon|evening|day)|how are you(?: doing)?(?: today)?|how(?:'s| is) it going|what's up`,
    ),
  ],
  [
    "thanks",
    whole(
      String.raw`(?:many )?thanks?(?: you)?(?: so much| very much| a lot)?|thank you.{0,12}|cheers|great|nice|perfect|lovely|you(?:'re| are) (?:great|funny|sweet|the best|nice|lovely)`,
    ),
  ],
];
/** Small talk, and nothing about the day. It gets one line and changes nothing. */
export const chatIn = (text: string): Chat | null =>
  CHATS.find(([, is]) => is.test(flat(text).trim()))?.[0] ?? null;

/** Says the same to the same words, and not always the same. */
const pick = (two: [string, string], text: string) => two[text.length % 2]!;
/** A long title makes a long line, and the facts have it anyway. */
const SHORT = 24;

/** They got what they asked for, and it is what this planner stands up against. */
function isAgainst(temper: TemperKey, real: Day, before: Day, after: Day): boolean {
  const [was, is] = [measure(real, before), measure(real, after)];
  const gone = (m: typeof is) => m.dropped + m.later;
  const people = (m: typeof is) => m.asks.length + m.tells.length + m.outside;
  switch (temper) {
    case "ask":
      return is.takenOver < was.takenOver;
    case "keep":
      return gone(is) > gone(was);
    case "big":
      return (was.keptBig && !is.keptBig) || is.gaveUpBig > was.gaveUpBig;
    case "quiet":
      return people(is) > people(was);
    case "home":
      return is.trips > was.trips;
    case "room":
      return is.slack < 30 && is.slack < was.slack;
    case "evening":
      return is.endsAt > 18 * 60 && is.endsAt > was.endsAt;
    case "people":
      return is.letDown > was.letDown;
  }
}

type About = { temper: TemperKey; text: string; real: Day; now: Day };
export type Own = {
  /** Its own line */
  own: string;
  /** What is true, without what the line has said already. Empty after small talk. */
  facts: string;
  /** The words it says out loud. After a change that is its own line: the hours are on the screen. */
  aloud: string;
};

/** A list that breaks off answers nothing: the whole of it stands next to the planner. */
const BREAKS_OFF = / And \d+ more\.$/;
const firstOf = (says: string) => /^.+?[.?!](?= |$)/.exec(says)?.[0] ?? says;
const WHY =
  /^\W*(?:(?:but|and|so) )?(?:why|how come)(?: (?:this|that|so|not|this plan|this way|like this|did you do (?:this|that|it)))?\W*$/;
const LEAD = /^(?:Done\.|I can’t make that work\.) (?=\S)/;
export const chatted = (temper: TemperKey, chat: Chat): Own => ({
  own: CAST[temper][chat],
  facts: "",
  aloud: CAST[temper][chat],
});
export function inOwnWords(about: About, did: Pick<Did, "says" | "changed" | "day" | "no" | "offers">): Own {
  const own = lineFor(about, did),
    all = upper(did.says.replace(LEAD, "")),
    facts = did.says === SO ? "" : BREAKS_OFF.test(all) ? firstOf(all) : all;
  const isEnough = did.changed && did.no === undefined && did.says.startsWith("Done.");
  const aloud = `${own} ${facts}`.trim();
  return { own, facts, aloud: isEnough || aloud.length > ALOUD_CHARS ? own : aloud };
}

function lineFor(
  { temper, text, real, now }: About,
  { says, changed, day, no, offers }: Parameters<typeof inOwnWords>[1],
): string {
  const self: Self = CAST[temper],
    said = flat(text);
  if (changed) {
    if (isAgainst(temper, real, now, day)) return self.against;
    // Not all of it, or not quite: nobody cheers about that.
    if (no !== undefined || !says.startsWith("Done.")) return pick(self.answer, text);
    const [thing, more] = thingsIn(now, text);
    const it = thing && !more ? upper(nameThing(thing)) : "";
    return it && it.length <= SHORT ? self.doneIt.replace("{it}", it) : pick(self.done, text);
  }
  if (says === LOST || (offers.length && no === undefined)) return self.back;
  if (no !== undefined) return pick(self.cant, text);
  if (says === SO) return self.so;
  if (/\bsure\b/.test(said)) return self.sure;
  // Its belief is the reason for the whole plan. For one thing in it the facts have the reason.
  if (WHY.test(said)) return self.why;
  return says.endsWith("?") ? self.back : pick(self.answer, text);
}
