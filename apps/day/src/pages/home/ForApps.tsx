import { useState } from "react";
import { Link } from "wouter";
import { store, install } from "virtual:examples";
import { reached } from "../../site/count";

export function ForApps() {
  const [copied, set] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(install);
      set(true);
      reached("copied the install line");
    } catch {
      prompt("Copy the install command", install);
    }
  }
  return (
    <section className="builders" aria-label="For builders">
      <h2>For builders: the same copies, in your app.</h2>
      <p>Three agents clean up one live shop. Nobody asked for what is red.</p>
      <table className="shop-preview">
        <caption>“{store.job}”</caption>
        <thead>
          <tr>
            <th scope="col">Customer</th>
            {store.agents.map((name) => (
              <th scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {store.rows.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              {row.did.map((says, i) => (
                <td key={i}>{says ? <span>{says}</span> : "Left alone"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Link className="go" href="/dry-run">
        Try it on a live shop
      </Link>
      <section className="sample-code">
        <h3>Let agents loose on your live app, in copies.</h3>
        <pre tabIndex={0} aria-label="Convex example">
          <code>{`const world = await worlds.open(ctx, { name: idea });
await ctx.scheduler.runAfter(0, internal.agent.think, { world, idea });
return world;`}</code>
        </pre>
        <div className="install-command">
          <code>{install}</code>
          <button type="button" className="quiet" onClick={() => void copy()} aria-live="polite">
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <Link href="/docs/engine">Read the docs</Link>
      </section>
    </section>
  );
}
