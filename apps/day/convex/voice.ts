// Speaking your day. The browser talks to the speech service itself, with a token that is good for one minute. The key
// stays here, and no sound passes through this app.
import { v } from "convex/values";
import { checkVisitor, refuse } from "./access";
import { internal } from "./_generated/api";
import { action, env, internalMutation, query } from "./_generated/server";
import { atMost, SPEECH_SECONDS } from "./limits";
import { report, watched } from "./report";

const TOKENS = "https://token.assemblyai.com/v1/token";

/** Whether there is a microphone to offer. */
export const on = query({ args: {}, returns: v.boolean(), handler: async () => !!env.ASSEMBLYAI_API_KEY });

export const token = action({
  args: { visitor: v.string() },
  returns: v.object({ token: v.string(), seconds: v.number() }),
  handler: (ctx, { visitor }): Promise<{ token: string; seconds: number }> =>
    watched("voice.token", async () => {
      checkVisitor(visitor);
      const key = env.ASSEMBLYAI_API_KEY ?? refuse("Speaking is not set up here. Type your day instead.");
      await ctx.runMutation(internal.voice.count, { visitor });
      const answer = await fetch(TOKENS, {
        method: "POST",
        headers: { authorization: key, "content-type": "application/json" },
        body: JSON.stringify({
          product: "streaming",
          expires_in_seconds: 60,
          max_session_duration_seconds: SPEECH_SECONDS,
        }),
        signal: AbortSignal.timeout(8_000),
      }).catch(() => null);
      const given = answer?.ok ? ((await answer.json()) as { token?: unknown }) : null;
      if (typeof given?.token === "string") return { token: given.token, seconds: SPEECH_SECONDS };
      await report("voice.token", answer ? `http_${answer.status}` : "no_answer");
      return refuse("The microphone service does not answer. Type your day instead.");
    }),
});

// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const count = internalMutation({
  args: { visitor: v.string() },
  handler: async (ctx, { visitor }) => {
    await atMost(
      ctx,
      "voicePerVisitor",
      visitor,
      "That is a lot of speaking for one hour.",
      "Type your day instead.",
    );
    await atMost(
      ctx,
      "voicePerDay",
      undefined,
      "Too many people are speaking today.",
      "Type your day instead.",
    );
  },
});
