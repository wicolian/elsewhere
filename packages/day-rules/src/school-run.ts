import { literal } from "./literal.ts";
import type { Day, Person, Thing } from "./types.ts";
import { asVerb } from "./words.ts";

const CARE =
  "(?:school|pre-?school|nursery|kindergarten|kita|day ?care|cr[eè]che|child ?minder|playgroup|after.?school club|breakfast club|holiday club|camp)\\b(?! (?:play|concert|evening|meeting|trip|fair|fete|sports|party|open|assembly|visit|tour))";
const KIDS = "kids?|child(?:ren)?|baby|toddlers?|twins|little ones?|son|daughter|boys?|girls?";
const CLUB =
  "(?:swimming|football|handball|basketball|volleyball|netball|baseball|softball|athletics|fencing|piano|violin|guitar|scouts|soccer|ballet|dance|karate|judo|gymnastics|tennis|rugby|cricket|hockey|choir|drama|training|practice|class|lessons?|club|match)\\b";

/**
 * What a thing is to a child.
 * run: somebody brings or fetches them. minding: somebody stays with them. club: something of theirs that begins without you, too.
 */
type ForChild = "run" | "minding" | "club";

/** The many ways a parent writes it down: "school run", "taking baby to nursery", "kids from school", "get Mia". */
function waysToSay(names: string[]): [ForChild, RegExp][] {
  const one = `(?:(?:the|my|our) )?(?:${[...names.map(literal), KIDS].join("|")})(?!['’\\w])`;
  const child = `${one}(?:(?:,| and| &) ${one})*`,
    theirs = `(?:${one}|${names.map(literal).join("|") || "kids"})(?:['’]s?)?`;
  const ways: [ForChild, string][] = [
    ["run", `(?:${theirs} )?${CARE} run`],
    ["run", `(?:${theirs} )?(?:${CARE} )?(?:drop.?off|pick.?up)`],
    [
      "run",
      `(?:take|bring|drive|walk|drop|get|pick|collect|fetch)(?: up| off)?(?: ${child})?(?: up| off)? (?:to|from|at) (?:the |${theirs} )?${CARE}.*`,
    ],
    [
      "run",
      `(?:pick up|collect|fetch|drop|drop off) ${child}(?: (?:off|home|early|from|with|and|then|after|before)\\b.*)?`,
    ],
    ["run", `(?:pick|bring) ${child} (?:up|home|from)\\b.*|get ${child}(?: (?:home|from)\\b.*)?`],
    ["run", `${child} (?:to|from|at) (?:the )?${CARE}.*`],
    ["run", `(?:${theirs} ${CARE}|(?:the )?(?:nursery|day ?care|cr[eè]che|child ?minder|kindergarten|kita))`],
    ["run", `get ${child} (?:ready|dressed)\\b.*`],
    [
      "minding",
      `(?:look after|babysit|mind|watch|stay with|sit with|care for) ${child}(?: (?:while|until|at|with|for)\\b.*)?`,
    ],
    ["club", `(?:take|bring|drive|walk|drop) ${child}(?: off)? (?:to|at) .*${CLUB}.*`],
    ["club", `${theirs} ${CLUB}.*`],
  ];
  return ways.map(([what, way]) => [what, new RegExp(`^(?:${way})$`, "iu")]);
}

/** The people of a day never change while somebody plans it, and the planner asks about the same few titles all the time. */
const known = new WeakMap<Person[], (title: string) => ForChild | null>();

export function forChild({ people }: Day, { title }: Pick<Thing, "title">): ForChild | null {
  let ask = known.get(people);
  if (!ask) {
    const ways = waysToSay(
        people.filter((p) => p.role === "child").map((p) => p.name.replace(/^(?:The|Your) /, "")),
      ),
      answers = new Map<string, ForChild | null>();
    known.set(
      people,
      (ask = (said) => {
        let answer = answers.get(said);
        if (answer === undefined)
          answers.set(said, (answer = ways.find(([, way]) => way.test(asVerb(said).trim()))?.[0] ?? null));
        return answer;
      }),
    );
  }
  return ask(title);
}
