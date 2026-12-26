// Each planner has a voice of its own, by ElevenLabs. It only ever says what it says on the screen: the words come from the
// plan's own row, so nobody can make it say something else.
// elsewhere-ignore-file: a voice changes nothing
import { v } from "convex/values";
import type { TemperKey } from "day-rules";
import { key, refuse } from "../access";
import { internal } from "../_generated/api";
import { action, env } from "../_generated/server";
import { report, watched } from "../report";
import { what } from "./desk";

const SPEECH = "https://api.elevenlabs.io/v1/text-to-speech";
const PATIENCE_MS = 10_000;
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
  args: { world: v.string(), ...key, what },
  returns: v.bytes(),
  handler: (ctx, args): Promise<ArrayBuffer> =>
    watched("talk.speak", async () => {
      const secret = env.ELEVENLABS_API_KEY ?? refuse("There is no voice here. The words are on the screen.");
      const { text, temper } = await ctx.runMutation(internal.talk.desk.lines, args);
      const query = new URLSearchParams({ output_format: "mp3_44100_64", enable_logging: "false" });
      const answer = await fetch(`${SPEECH}/${VOICES[temper]}?${query}`, {
        method: "POST",
        headers: { "xi-api-key": secret, "content-type": "application/json" },
        body: JSON.stringify({ text, model_id: "eleven_flash_v2_5", language_code: "en" }),
        signal: AbortSignal.timeout(PATIENCE_MS),
      }).catch(() => null);
      if (answer?.ok) return await answer.arrayBuffer();
      await report("talk.speak", answer ? `http_${answer.status}` : "no_answer");
      return refuse("The voice does not answer. The words are on the screen.");
    }),
});
