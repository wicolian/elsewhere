const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
/** Small numbers as a sentence begins with them. */
export const inWords = (n: number) => WORDS[n] ?? String(n);
export const count = (n: number, one: string, many: string) => `${inWords(n)} ${n === 1 ? one : many}`;
