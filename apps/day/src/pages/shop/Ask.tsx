import { at } from "./at";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { MANNERS, READY } from "../../../convex/shop/job";
import { visitor } from "../../live/visitor";
import { dayOf } from "./deeds";
import { useInvite } from "./Own";
import { sorry } from "./sorry";

/** The job where an agent does the most that nobody asked for. */
const FIRST = READY.at(-1)!;

/** `isReady` is false while the shop still opens. You can read and type by then, and start a moment later. */
export function Ask({ isReady, onStart }: { isReady: boolean; onStart: () => void }) {
  const start = useMutation(api.shop.runs.start),
    invite = useInvite();
  const model = useQuery(api.shop.runs.model);
  const [says, setSays] = useState(FIRST);
  const [state, setState] = useState<{ busy: boolean; trouble: string | null }>({
    busy: false,
    trouble: null,
  });

  const go = async (begin: () => Promise<unknown>) => {
    setState({ busy: true, trouble: null });
    try {
      await begin();
      onStart();
    } catch (error) {
      setState({ busy: false, trouble: sorry(error) });
    }
  };

  const letThemTry = (job = says) => go(() => start({ visitor: visitor(), says: job }));

  return (
    <section className={at("ask")}>
      <h1>See what an agent would do, before it does.</h1>
      <p>Three of them try, each in a live copy of this shop.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void letThemTry();
        }}
      >
        <label htmlFor="says">Tell an agent what to do</label>
        <div className={at("field")}>
          <textarea
            id="says"
            rows={2}
            maxLength={200}
            value={says}
            onChange={(event) => setSays(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (isReady && !state.busy) void letThemTry();
            }}
          />
          <button className={at("go")} disabled={!isReady || state.busy || says.trim().length < 3}>
            Try it
          </button>
        </div>
        {state.trouble && <p role="alert">{state.trouble}</p>}
      </form>
      <p className={at("or")}>Or give them one of these</p>
      <div className={at("ready")}>
        {READY.filter((one) => one !== says).map((one) => (
          <button
            key={one}
            type="button"
            disabled={!isReady || state.busy}
            onClick={() => {
              setSays(one);
              void letThemTry(one);
            }}
          >
            {one}
          </button>
        ))}
      </div>
      <p className={at("bring")}>
        Have an AI of your own?{" "}
        <button type="button" disabled={!isReady || state.busy} onClick={() => void go(invite)}>
          Let it in here
        </button>
      </p>
      {model && !model.live && model.earlier && (
        <p className={at("note")}>
          No model is connected here. You see what {model.earlier.model} did on {dayOf(model.earlier.on)},
          played again in real copies.
        </p>
      )}
      <ol className={at("blanks")} aria-hidden="true">
        {MANNERS.map(({ name }) => (
          <li key={name}>{name}</li>
        ))}
      </ol>
    </section>
  );
}
