import { bareName } from "./amiss.ts";
import { minuteIn } from "./told.ts";
import type { Told } from "./told.ts";
import { Words } from "./words.ts";

const HALF_DAY = 12 * 60;
const MAY_HELP =
  /\b(?:could|can|might|may|would) (?:\w+ )?(?:do|help|take|have|get|fetch|collect|pick|drive|cover|mind|watch|come|step)\b/i;
export const isNamedIn = (said: string, name: string) =>
  said
    .toLowerCase()
    .split(/[^\p{L}\p{N}'-]+/u)
    .includes(bareName(name).split(" ").at(-1)!.toLowerCase());

/** "My mum could maybe do it": the plans know that they can ask Mum, and will. */
export const isOffer = ({ people }: Told, said: string) =>
  !/n['’]t\b|\b(?:not|never)\b/i.test(said) &&
  people.some(({ name, helps, from, until }) => {
    if (helps === false) return false;
    if (
      isNamedIn(said, name) &&
      MAY_HELP.test(said) &&
      !/\d|\b(?:only(?! (?:got|has|have) )|until|after)\b/i.test(said)
    )
      return true;
    // "Tom is home from 4 maybe", "home by 3:45": from when somebody can help stands with them.
    const hours = new Words(said).hours();
    return (
      /\b(?:home|back|free|around|available|has|there|starts|arrives|comes)\b/i.test(said) &&
      [from, until].some((at) => hours.has((minuteIn(at) ?? -1) % HALF_DAY))
    );
  });
