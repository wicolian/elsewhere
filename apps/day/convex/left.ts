// For whoever runs the place: how much of its share an address still has today.
// npx convex run left:of '{"ip":"203.0.113.9"}'
import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { drawerOf, limiter } from "./limits";

export const of = internalQuery({
  args: { ip: v.string() },
  returns: v.object({ days: v.number(), asks: v.number(), talks: v.number() }),
  handler: async (ctx, { ip }) => {
    const left = async (name: "dayPerAddress" | "askPerAddress" | "talkPerAddress") =>
      (await limiter.getValue(ctx, name, { key: drawerOf(ip) })).value;
    return {
      days: await left("dayPerAddress"),
      asks: await left("askPerAddress"),
      talks: await left("talkPerAddress"),
    };
  },
});
