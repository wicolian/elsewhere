import { Link } from "wouter";
export function ForApps() {
  return (
    <section className="builders">
      <h2>Let agents loose on your live app, in copies.</h2>
      <pre tabIndex={0} aria-label="Convex example">
        <code>{`const world = await worlds.open(ctx, { name: idea });
await ctx.scheduler.runAfter(0, internal.agent.think, { world, idea });
return world;`}</code>
      </pre>
      <Link href="/docs/engine">Build with Elsewhere</Link>
    </section>
  );
}
