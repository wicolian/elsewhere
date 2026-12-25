const KEY = "elsewhere.name";

/** What you signed your last messages with, in this browser. */
export function lastName(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return ""; // storage is blocked: you type it again
  }
}

export function keepName(name: string) {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // as above
  }
}
