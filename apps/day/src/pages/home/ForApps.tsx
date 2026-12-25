import { Link } from "wouter";

const CODE = `import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, worlds } from "./elsewhere";

export const tryIt = mutation({
  args: { idea: v.string() },
  handler: async (ctx, { idea }) => {
    const world = await worlds.open(ctx, { name: idea });
    await ctx.scheduler.runAfter(0, internal.agent.think, { world, idea });
  },
});

export const keep = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.merge(ctx, id),
});`;

export function ForApps() {
  return (
    <section className="part apps">
      <div className="words">
        <h2>Your app can have an elsewhere too.</h2>
        <p>
          The copies are no trick of this page. Elsewhere is a Convex component. Change one import, and every
          function of your app can also run in a copy of itself: same code, same live screens, other facts.
          Agents try things there. You merge the one you like.
        </p>
        <Link href="/docs/engine" className="go">
          Add it to your app
        </Link>
      </div>
      <pre tabIndex={0} aria-label="Example code">
        <code>{CODE}</code>
      </pre>
    </section>
  );
}
