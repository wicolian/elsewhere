import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../../live/problem";
import { Notice } from "../../ui/Notice";
import { reached } from "../../site/count";

type Thing = { key: string; title: string };
type Props = {
  token: string;
  /** what can't go ahead without them */
  things: Thing[];
  /** they said yes before, and something came up */
  changing: boolean;
  done(): void;
  back(): void;
};

/** Yes or no. When it is about several things, a no can be about some of them. */
export function YesOrNo({ token, things, changing, done, back }: Props) {
  const answer = useMutation(api.replies.answer);
  const [note, setNote] = useState("");
  /** the parts that don't work. null: not asked yet */
  const [cant, setCant] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const say = (what: "yes" | "no") => {
    setBusy(true);
    answer({ token, answer: what, note, ...(cant ? { cant } : {}) })
      .then(() => {
        reached("answered a message", { answer: what, on: "a page of their own" });
        done();
      })
      .catch((error: unknown) => setProblem(sentence(error)))
      .finally(() => setBusy(false));
  };
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      {cant && <WhichPart things={things} cant={cant} pick={setCant} />}
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={200}
        aria-label="Add a few words, if you like"
        placeholder="Add a few words, if you like"
      />
      {cant ? (
        <div className="acts">
          <button type="button" className="go" disabled={busy || !cant.length} onClick={() => say("no")}>
            {cant.length === things.length ? "No to all of it" : "No to that, yes to the rest"}
          </button>
          <button type="button" className="go no" disabled={busy} onClick={() => setCant(null)}>
            Go back
          </button>
        </div>
      ) : (
        <div className="acts">
          <button type="button" className="go" disabled={busy} onClick={changing ? back : () => say("yes")}>
            {changing ? "It still works" : "Yes, that works"}
          </button>
          <button
            type="button"
            className="go no"
            disabled={busy}
            onClick={() => (things.length > 1 ? setCant([]) : say("no"))}
          >
            Sorry, no
          </button>
        </div>
      )}
      <Notice says={problem} close={() => setProblem(null)} />
    </form>
  );
}

type PartProps = { things: Thing[]; cant: string[]; pick(cant: string[]): void };

function WhichPart({ things, cant, pick }: PartProps) {
  return (
    <fieldset className="which">
      <legend>What can't you do? Tap it.</legend>
      {things.map(({ key, title }) => {
        const isOut = cant.includes(key);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={isOut}
            onClick={() => pick(isOut ? cant.filter((one) => one !== key) : [...cant, key])}
          >
            {title}
          </button>
        );
      })}
    </fieldset>
  );
}
