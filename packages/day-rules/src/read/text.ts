/** A piece of the text the person typed: from here, up to but not including there. */
export type Span = { from: number; to: number };

/** Lower case and plain quotes and dashes, without changing a single position. */
export const flat = (text: string) =>
  text
    .replace(/[A-ZÀ-ÖØ-Þ]/g, (c) => c.toLowerCase())
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/[\t\u00a0]/g, " ");

export const inside = (text: string, span: Span) => text.slice(span.from, span.to);

/** The span without spaces and stray punctuation at its ends. */
export function trim(text: string, { from, to }: Span): Span {
  while (from < to && /[\s,;:.!?\-*•·)\]/&+]/.test(text[from]!)) from++;
  while (to > from && /[\s,;:.!?\-*•·([/&+]/.test(text[to - 1]!)) to--;
  return { from, to };
}

/** Everywhere a pattern is found, inside a span. The pattern needs the "g" flag. */
export function* findAll(
  text: string,
  pattern: RegExp,
  span: Span = { from: 0, to: text.length },
): Generator<RegExpExecArray & { from: number; to: number }> {
  for (const m of inside(text, span).matchAll(pattern)) {
    if (!m[0]) continue;
    const from = span.from + m.index;
    yield Object.assign(m, { from, to: from + m[0].length }) as RegExpExecArray & Span;
  }
}
