export type Rect = { x: number; y: number; w: number; h: number };
export type View = "city" | "asking" | "review";
export type Page = { view: View; width: number; height: number; chosen: number | null; head: number; foot: number;
  /** the copies from best to worst, once that is known */ order: number[] | null };
export type Layout = {
  reality: Rect;
  worlds: Rect[];
  /** how tall the page gets */ height: number;
  /** room under a print for its caption */ caption: number;
  sheet: Rect | null;
  margin: number;
  phone: boolean;
};

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];

/** Where every print sits. Reality is always one of the nine, and always in full colour. */
export function layout(page: Page): Layout {
  const phone = page.width < 760;
  const margin = phone ? 12 : Math.round(Math.max(16, Math.min(26, page.width * 0.016)));
  if (page.view === "city") return city(page, margin, phone);
  if (page.view === "asking") return phone ? askingOnPhone(page, margin) : asking(page, margin);
  return phone ? reviewOnPhone(page, margin) : review(page, margin);
}

/** On a phone the title sits above the print. On a wide screen it is cut into the corner. */
function city({ width, height, head, foot }: Page, margin: number, phone: boolean): Layout {
  const top = phone ? head : margin, reality = { x: margin, y: top, w: width - margin * 2, h: Math.max(phone ? 220 : 260, height - top - foot) };
  return { reality, worlds: EIGHT.map(() => reality), height: reality.y + reality.h + foot, caption: 0, sheet: null, margin, phone };
}

/** Three by three with reality in the middle, so every copy sits next to the thing it was copied from. */
function asking({ width, height, head }: Page, margin: number): Layout {
  const gap = 18, caption = 58;
  const w = (width - margin * 2 - gap * 2) / 3, h = Math.max(120, (height - head - margin * 0.5 - caption * 3) / 3);
  const at = (i: number): Rect => ({ x: margin + (i % 3) * (w + gap), y: head + Math.floor(i / 3) * (h + caption), w, h });
  return {
    reality: at(4), worlds: EIGHT.map((i) => at(i < 4 ? i : i + 1)),
    height: Math.max(height, head + 3 * (h + caption)), caption, sheet: null, margin, phone: false,
  };
}

/** Two by two under reality. When the plans are in, the best one moves to the top. */
function askingOnPhone({ width, head, order }: Page, margin: number): Layout {
  const gap = 12, caption = 92, seat = (i: number) => (order ? order.indexOf(i) : i), w = (width - margin * 2 - gap) / 2, h = Math.round(w * 0.72);
  const reality = { x: margin, y: head, w: width - margin * 2, h: Math.round((width - margin * 2) * 0.46) };
  const top = reality.y + reality.h + 54;
  return {
    reality, worlds: EIGHT.map(seat).map((i) => ({ x: margin + (i % 2) * (w + gap), y: top + Math.floor(i / 2) * (h + caption), w, h })),
    height: top + 4 * (h + caption) + 24, caption, sheet: null, margin, phone: true,
  };
}

/** The chosen print grows. Reality and the other seven become a strip of thumbnails under it. */
function strip(big: Rect, y: number, h: number, gap: number, chosen: number | null) {
  const w = (big.w - gap * 7) / 8, thumb = (i: number): Rect => ({ x: big.x + i * (w + gap), y, w, h });
  const order = EIGHT.filter((i) => i !== chosen);
  return { reality: thumb(0), worlds: EIGHT.map((i) => (i === chosen ? big : thumb(order.indexOf(i) + 1))) };
}

function review({ width, height, chosen }: Page, margin: number): Layout {
  const side = Math.min(470, width * 0.34), thumbs = 70, gap = 18;
  const big = { x: margin, y: margin, w: width - margin * 3 - side, h: height - margin * 2 - thumbs - gap };
  return {
    ...strip(big, big.y + big.h + gap, thumbs, 12, chosen),
    height, caption: 0, sheet: { x: width - margin - side, y: margin, w: side, h: height - margin * 2 }, margin, phone: false,
  };
}

function reviewOnPhone({ width, height, chosen }: Page, margin: number): Layout {
  const big = { x: margin, y: margin, w: width - margin * 2, h: Math.round(height * 0.4) };
  return {
    ...strip(big, big.y + big.h + 10, 30, 6, chosen),
    height: 0, caption: 0, sheet: { x: margin, y: big.y + big.h + 52, w: big.w, h: 0 }, margin, phone: true,
  };
}
