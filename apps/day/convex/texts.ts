// What a text means. Nothing here knows a day or a phone, only words. Whatever is not one of these few is trouble, and
// goes the same way as words typed on the page.

export type Meaning =
  | { is: "code"; code: string }
  | { is: "number"; number: number }
  | { is: "trouble"; text: string }
  | { is: "more" | "day" | "stop" | "undo" | "hello" | "nothing" };

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
const PICK = new RegExp(
  `^(?:keep |number |plan |day |no (?=\\d))*(\\d{1,3}|${NUMBERS.join("|")})(?: please| thanks)*$`,
);
const SAYS: [RegExp, Exclude<Meaning["is"], "code" | "number" | "trouble">][] = [
  [/^(stop|unlink|unsubscribe|quit|stop texting me)$/, "stop"],
  [/^(more|show more|the others|others)( please)?$/, "more"],
  [/^(day|my day|show me my day|show my day)$/, "day"],
  [/^undo( that| it)?$/, "undo"],
  [/^(help|hi|hello|hey|start|test)$/, "hello"],
  // An emoji on its own has no letters left at this point.
  [
    /^(|ok|okay|k|thanks|thank you|thx|great|good|cool|perfect|nice|super|got it|will do)( thanks| thank you)?$/,
    "nothing",
  ],
];

export function meaningOf(text: string): Meaning {
  const low = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const code = codeIn(low);
  if (code) return { is: "code", code };
  const said = low.join(" ");
  const number = PICK.exec(said)?.[1];
  if (number) return { is: "number", number: NUMBERS.indexOf(number) + 1 || Number(number) };
  const known = SAYS.find(([like]) => like.test(said));
  return known ? { is: known[1] } : { is: "trouble", text };
}

/**
 * The words a phone proves itself with. Not digits: Photon holds back anything on its shared lines that looks like a
 * one-time password. There are 256 of them, so three make sixteen million codes, and each works once and for minutes.
 */
const WORDS = (
  "acorn almond amber anchor apple apricot arrow atlas aspen bagel balloon bamboo banana barley basil basket beacon " +
  "beetle berry birch biscuit blanket blossom bonnet bottle bramble breeze brick bronze brook bubble bucket butter " +
  "button cabin cactus camel candle canoe canvas canyon caramel carrot castle cedar cello chalk cherry chestnut " +
  "cider cinnamon citrus clover cobalt cobble coconut comet copper coral cotton cricket crimson crystal cupboard " +
  "curtain daisy dahlia denim desert dolphin domino donkey dragon drum dune eagle ebony echo elbow ember emerald " +
  "falcon feather fennel fern fiddle fig finch flannel flint flute forest fossil fountain fox galaxy garnet geyser " +
  "ginger glacier goblet granite grape guitar hammock harbor harvest hazel heather hedge heron hickory honey " +
  "horizon igloo indigo iris island ivory ivy jacket jade jasmine jigsaw juniper kayak kettle kiwi koala ladder " +
  "lagoon lantern lava lavender lemon lentil lichen lilac lime linen lizard llama lobster lotus lunar magnet mango " +
  "maple marble marigold marsh meadow melon mint mitten mocha moose mosaic moss mulberry mustard nectar nettle " +
  "nutmeg oasis oat ocean olive onion opal orbit orchard orchid otter oyster paddle panda papaya paprika parrot " +
  "pasture peach peanut pebble pelican pepper pigeon pillow pine planet plum pocket pony poppy prairie pretzel " +
  "puffin pumpkin quartz quill quilt rabbit radish rainbow raisin raven reef ribbon river robin rocket rosemary ruby " +
  "saddle saffron salmon sandal sapphire satin scarlet seal sesame shell silver sparrow spruce squirrel starling " +
  "sunset swan teapot thistle thyme tiger timber topaz tulip tundra turnip turtle umbra vanilla velvet violet " +
  "waffle walnut willow winter yarrow zebra clay cocoa gravel heath peacock tangerine"
).split(" ");

export const newCode = () => [...crypto.getRandomValues(new Uint8Array(3))].map((at) => WORDS[at]!).join(" ");

/** The first thing they text, written for them. */
export const firstWords = (code: string) => `Link my day: ${code}`;

function codeIn(words: string[]): string | null {
  const at = words.findIndex(
    (_, i) => i + 3 <= words.length && words.slice(i, i + 3).every((word) => WORDS.includes(word)),
  );
  return at < 0 ? null : words.slice(at, at + 3).join(" ");
}

/** A phone number the way every phone network writes it, or null. */
export function numberIn(typed: string): string | null {
  const bare = typed.replace(/[\s().\-/]/g, "").replace(/^00/, "+");
  return /^\+[1-9]\d{7,14}$/.test(bare) ? bare : null;
}
