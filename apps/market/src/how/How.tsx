import type { ReactNode } from "react";
import { LedgerDemo } from "./LedgerDemo";

/** Under the city: what is going on, and how to do it to your own app. */
export function How({ top }: { top: number }) {
  return (
    <article className="how" id="how" style={{ marginTop: top }}>
      <header>
        <h2>The market is an ordinary Convex app. It just learned to be in nine places at once.</h2>
        <p>
          Elsewhere is a Convex component. It gives a running app copies of itself that are cheap to open, safe to break and easy to keep. Agents work
          in the copies. You decide which one happens.
        </p>
      </header>

      <section className="steps">
        <Step title="Change one import" code={[["-", 'import { query, mutation } from "./_generated/server";'], ["+", 'import { query, mutation } from "./elsewhere";']]}>
          Your functions stay as they are. They can now be told which copy to run in.
        </Step>
        <Step title="Use your own functions in a copy" code={[
          [" ", 'const copy = await worlds.open(ctx, { name: "Boats" });'],
          [" ", 'await ctx.runMutation(api.levers.hireFerry, { world: copy, city, visitor, ferry: "north", until: 300 });'],
          [" ", "await worlds.merge(ctx, copy);"],
        ]}>
          The same mutation your buttons call. An agent needs no special version, and it cannot reach anything your app would not let it reach.
        </Step>
        <Step title="Wrap a screen to see it there" code={[[" ", "<World id={copy}>"], [" ", "  <OrderBoard />"], [" ", "</World>"]]}>
          The component you already wrote, live, showing the copy.
        </Step>
      </section>

      <section>
        <h2>A copy starts empty</h2>
        <p>Nothing is copied when you open one. It reads reality until somebody writes, and then it keeps only what they wrote. Try it.</p>
        <LedgerDemo />
      </section>

      <section className="ideas">
        <div><h3>Keep the decision, not the dream</h3><p>An agent decides in one copy, then opens a second copy from it and lives the whole evening there. That dream writes hundreds of rows. It is thrown away, and the merge carries only the decision.</p></div>
        <div><h3>The outside world waits</h3><p>Texts, refunds and scheduled jobs are held inside a copy, each with a sentence you can read first. They go out once, when you make it real. If you never do, nobody hears a thing.</p></div>
        <div><h3>Every copy has its own clock</h3><p>Time can run fast in a copy. Jobs due at nine run when that copy’s clock says nine, in order, while the real clock still says eight.</p></div>
      </section>
    </article>
  );
}

function Step({ title, code, children }: { title: string; code: [string, string][]; children: ReactNode }) {
  return (
    <div>
      <h3>{title}</h3>
      <pre><code>{code.map(([mark, line]) => <span key={line} className={mark === "-" ? "out" : mark === "+" ? "in" : undefined}>{line}{"\n"}</span>)}</code></pre>
      <p>{children}</p>
    </div>
  );
}
