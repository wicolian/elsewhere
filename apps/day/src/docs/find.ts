import type { Page } from "./pages";

export type Found = { path: string; page: string; title: string; words: string; score: number };

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
export const wordsIn = (text: string): string[] =>
  plain(text).match(/[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*/gu) ?? [];

/** The parts of the docs that have every word, best first. A word may be the beginning of one on the page. */
export function find(pages: Page[], asked: string, most = 8): Found[] {
  const wanted = wordsIn(asked);
  if (!wanted.length) return [];
  const all = pages.flatMap((page) =>
    page.sections.map(({ id, depth, title, words }): Found => {
      const [inPage, inTitle, inWords] = [wordsIn(page.name), wordsIn(title), wordsIn(words)];
      const scores = wanted.map((word) => {
        const starts = (one: string) =>
          one.startsWith(word) || one.split(".").some((part) => part.startsWith(word));
        if (inTitle.includes(word)) return 12;
        if (inTitle.some(starts)) return 8;
        if (inPage.some(starts)) return depth === 1 ? 10 : 2;
        const often = inWords.filter(starts).length;
        return often && 2 + Math.min(often, 4) / 2;
      });
      const score = scores.includes(0) ? 0 : scores.reduce((a, b) => a + b);
      const path = depth === 1 ? page.path : `${page.path}#${id}`;
      return { path, page: page.name, title: depth === 1 ? page.name : title, words, score };
    }),
  );
  return all
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, most);
}

/** The piece of the text around the first word that was asked for. */
export function around(text: string, asked: string, length = 120): string {
  const at = Math.max(0, Math.min(...wordsIn(asked).map((word) => positionOf(text, word))));
  if (!Number.isFinite(at) || at < length / 2) return cut(text, 0, length);
  return `… ${cut(text, text.indexOf(" ", at - length / 3) + 1, length)}`;
}

const positionOf = (text: string, word: string) => {
  const at = plain(text).search(new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/\./g, "\\.")}`, "u"));
  return at < 0 ? Infinity : at;
};
const cut = (text: string, from: number, length: number) =>
  text.length <= from + length
    ? text.slice(from)
    : `${text.slice(from, text.lastIndexOf(" ", from + length))} …`;
