const KEY = "elsewhere.visitor";
let mine: string | null = null;

/** A random token this browser makes and keeps. It opens the days made here, and nobody else ever sees it. */
export function visitor(): string {
  if (mine) return mine;
  const made = crypto.randomUUID().replaceAll("-", "");
  try {
    mine = localStorage.getItem(KEY) ?? made;
    localStorage.setItem(KEY, mine);
  } catch {
    mine = made; // storage is blocked: the day lasts as long as this tab
  }
  return mine;
}
