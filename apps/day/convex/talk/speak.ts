// Each planner has a voice of its own, by ElevenLabs. It only ever says what it says on the screen: the words come from the
// plan's own row, so nobody can make it say something else.
// elsewhere-ignore-file: a voice changes nothing
import { v } from "convex/values";
import type { TemperKey } from "day-rules";
import { key } from "../access";
import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { watched } from "../report";
import { what } from "./desk";
import { needsVoice, spoken } from "./sound";

/** Voices that ElevenLabs made for everybody to use. None of them is a copy of a person who did not agree to it. */
const VOICES: Record<TemperKey, string> = {
  ask: "cgSgspJ2msm6clMCkdW9",
  keep: "JBFqnCBsd6RMkjVDRZzb",
  big: "IKne3meq5aSn9XLyUdCD",
  quiet: "SAz9YHcvj6GT2YYXdXww",
  home: "XrExE9yKIg1WjnnlVkGX",
  room: "bIHbv24MWmeRgasZH58o",
  evening: "FGY2WhTYpPnrIDTdsKH5",
  people: "Xb7hH8MSUJpSbSDYk0k2",
};

export const aloud = action({
  args: { world: v.string(), ...key, what, other: v.optional(v.string()) },
  returns: v.bytes(),
  handler: (ctx, args): Promise<ArrayBuffer> =>
    watched("talk.speak", async () => {
      needsVoice();
      const { text, temper } = await ctx.runMutation(internal.talk.desk.lines, args);
      return await spoken(text, VOICES[temper], "talk.speak");
    }),
});
