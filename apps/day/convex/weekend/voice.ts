// Dad's own voice, for what he answers. It is the same one as in his clips, and it only ever says what stands on his weekend.
// elsewhere-ignore-file: a voice changes nothing
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { watched } from "../report";
import { needsVoice, spoken } from "../talk/sound";
import { seat } from "./door";

/** Made by ElevenLabs for everybody to use. It is no copy of a real person. */
const DADS = "pqHfZKP75CvOlQylNhV4";

export const aloud = action({
  args: { ...seat, n: v.number() },
  returns: v.bytes(),
  handler: (ctx, args): Promise<ArrayBuffer> =>
    watched("weekend.voice", async () => {
      needsVoice();
      return await spoken(await ctx.runMutation(internal.weekend.chat.words, args), DADS, "weekend.voice");
    }),
});
