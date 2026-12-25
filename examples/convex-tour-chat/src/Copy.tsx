import { useState } from "react";
import { useMutation } from "convex/react";
import { useQuery, useWorld, World } from "convex-elsewhere/react";
import { api } from "../convex/_generated/api";
import App from "./App";
import "./Copy.css";

/** The real chat, and next to it a copy of itself when somebody wants one. */
export default function Copy() {
  const [id, setId] = useState(() => location.hash.slice(1) || null);
  const openCopy = useMutation(api.worlds.open);

  const tryIt = (
    <button
      className="try"
      onClick={async () => {
        const id = await openCopy();
        location.hash = id;
        setId(id);
      }}
    >
      Try it in a copy
    </button>
  );
  return (
    <div className="chats">
      <section className="pane" aria-label="The real chat">
        <h2>The real chat</h2>
        <div>
          <App />
        </div>
      </section>
      {id ? (
        <World id={id} closed={tryIt}>
          <InCopy />
        </World>
      ) : (
        tryIt
      )}
    </div>
  );
}

/** The same chat again. It shows the copy because of the <World> around it. */
function InCopy() {
  const review = useQuery(api.worlds.review);
  return (
    <>
      <section className="pane copy" aria-label="Your copy">
        <h2>Your copy{review && `, from the chat at ${time(review.asOf)}`}</h2>
        <div>
          <App />
        </div>
      </section>
      {review && <Review {...review} />}
    </>
  );
}

function Review({ changes, effects, clashes }: Omit<Reviewed, "asOf">) {
  const id = useWorld()!;
  const refresh = useMutation(api.worlds.refresh);
  const merge = useMutation(api.worlds.merge);
  const discard = useMutation(api.worlds.discard);
  const [settle, setSettle] = useState<Record<string, "reality" | "world">>({});
  const unsettled = clashes.filter(({ key }) => !settle[key]).length;
  return (
    <aside>
      <h2>What the copy changed</h2>
      {changes.length === 0 && (
        <p>Nothing yet. Send, edit or like something in the copy.</p>
      )}
      <ul>
        {changes.map((change) => (
          <li key={change.id}>
            {change.table === "likes" ? (
              "One more like"
            ) : change.op === "added" ? (
              <>New message: {quote(change.doc.body)}</>
            ) : (
              <>
                {quote(change.fields.body?.from)} now says{" "}
                {quote(change.doc.body)}
              </>
            )}
          </li>
        ))}
      </ul>
      {effects.length > 0 && <h2>Waiting until it is real</h2>}
      <ul>
        {effects.map(({ id, label }) => (
          <li key={id}>{label}</li>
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
      <button onClick={() => refresh({ id })}>Get new real messages</button>
      <button onClick={() => discard({ id })}>Throw it away</button>
    </aside>
  );
}

type Reviewed = (typeof api.worlds.review)["_returnType"];

const time = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { timeStyle: "short" });
const quote = (text: unknown) => <q>{String(text)}</q>;
