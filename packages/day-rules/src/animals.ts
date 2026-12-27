import { byTitle } from "./words.ts";

/** The dog's walk, the cat's dinner. It can't wait for another day, and anybody with a key can do it. */
export const isForAnimal = byTitle(
  (title) =>
    /^let\b.* out$/i.test(title) ||
    /^(?:walk|feed|water|let out|milk|check on|muck out)\b.*\b(?:dogs?|pups?|puppy|puppies|cats?|kittens?|hens|chickens|horses?|pony|ponies|rabbits?|goats?|cows?|sheep|lambs?|animals|pets?)\b/i.test(
      title,
    ) ||
    /^(?:dog|puppy) walk$/i.test(title),
);
