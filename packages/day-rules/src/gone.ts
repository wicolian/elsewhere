import { literal } from "./literal.ts";

/** "Willem's grave", "a year since Willem died", "my late husband Willem". Nobody asks anything of Willem. */
export function hasDied(text: string, name: string): boolean {
  const them = `(?<![\\p{L}\\p{N}])${literal(name.replace(/^(?:the|your|my) /i, ""))}(?![\\p{L}\\p{N}])`;
  return new RegExp(
    [
      `${them}(?:['’]?s)? (?:[\\p{L}]+ )?(?:grave|funeral|memorial|ashes|headstone|death|burial|cremation|wake)(?![\\p{L}])`,
      `${them} (?:has |had |just |suddenly )*(?:died|passed(?: away| on)?(?=\\s*(?:$|[,.;!?]| (?:in|last|a|on|\\d)))|is dead)(?![\\p{L}])`,
      `(?:death|funeral|burial|grave|loss|memory) of (?:my |our )?(?:[\\p{L}]+ )?${them}`,
      `(?:my|our|the) late (?:[\\p{L}]+ )?${them}`,
    ].join("|"),
    "iu",
  ).test(text);
}
