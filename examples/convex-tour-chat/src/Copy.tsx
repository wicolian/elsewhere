import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { World } from "convex-elsewhere/react";
import { api } from "../convex/_generated/api";
import App from "./App";
import "./Copy.css";

/** The chat as it was, or the chat next to a copy of itself. */
export default function Copy() {
  const [id, setId] = useState(() => location.hash.slice(1) || null);
  const review = useQuery(api.worlds.review, id ? { id } : "skip");
  const openCopy = useMutation(api.worlds.open);
  const merge = useMutation(api.worlds.merge);
  const discard = useMutation(api.worlds.discard);
  const [settle, setSettle] = useState<Record<string, "reality" | "world">>({});

  const show = (id: string | null) => {
    location.hash = id ?? "";
    setSettle({});
    setId(id);
  };

  if (!id || !review) {
    return (
      <>
        <App />
        <button className="try" onClick={async () => show(await openCopy())}>
          Try it in a copy
        </button>
      </>
    );
  }

  const { openedAt, changes, effects, clashes } = review;
  const unsettled = clashes.filter(({ key }) => !settle[key]).length;
  return (
    <div className="side-by-side">
      <section className="pane" aria-label="The real chat">
        <h2>The real chat</h2>
        <div>
          <App />
        </div>
      </section>
      <section className="pane copy" aria-label="Your copy">
        <h2>
          Your copy, from the chat at{" "}
          {new Date(openedAt).toLocaleTimeString([], { timeStyle: "short" })}
        </h2>
        <div>
          <World id={id}>
            <App />
          </World>
        </div>
      </section>
      <aside>
        <h2>What the copy changed</h2>
        {changes.length === 0 && (
          <p>Nothing yet. Send, edit or like something in the copy.</p>
        )}
        <ul>
          {changes.map(({ id, table, op, fields }) => (
            <li key={id}>
              {table === "likes" ? (
                "One more like"
              ) : op === "added" ? (
                <>New message: {quote(fields.body.to)}</>
              ) : (
                <>
                  {quote(fields.body.from)} now says {quote(fields.body.to)}
                </>
              )}
            </li>
          ))}
        </ul>
        {effects.length > 0 && <h2>Waiting until it is real</h2>}
        <ul>
          {effects.map(({ id, payload }) => (
            <li key={id}>
              Ask the AI:{" "}
              {quote((payload as { messageBody: string }).messageBody)}
            </li>
          ))}
        </ul>
        {clashes.map(({ key, reality, world }) => (
          <fieldset key={key}>
            <legend>Both chats changed this message. Which one stays?</legend>
            {(["reality", "world"] as const).map((side) => (
              <label key={side}>
                <input
                  type="radio"
                  name={key}
                  checked={settle[key] === side}
                  onChange={() => setSettle({ ...settle, [key]: side })}
                />
                {side === "reality" ? "Real chat" : "Copy"}:{" "}
                {quote(side === "reality" ? reality : world)}
              </label>
            ))}
          </fieldset>
        ))}
        <button
          className="primary"
          disabled={changes.length === 0 || unsettled > 0}
          onClick={() => merge({ id, settle })}
        >
          Make it real
        </button>
        <button onClick={() => discard({ id })}>Throw it away</button>
      </aside>
    </div>
  );
}

const quote = (text: unknown) => <q>{String(text)}</q>;
