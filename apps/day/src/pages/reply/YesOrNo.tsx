import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { NOTE_CHARS } from "../../../convex/sizes";
import { sentence } from "../../live/problem";
import { reached } from "../../site/count";
import { Hours, type Part } from "./Part";

type Props = {
  token: string;
  things: Part[];
  changing: boolean;
  cant: string[] | null;
  pick(keys: string[] | null): void;
  done(): void;
};

export function YesOrNo({ token, things, changing, cant, pick, done }: Props) {
  const answer = useMutation(api.replies.answer);
  const [note, setNote] = useState("");
  const [isWriting, write] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const say = async (what: "yes" | "no") => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await answer({ token, answer: what, note, ...(cant ? { cant } : {}) });
      reached("answered a message", { answer: what, on: "a page of their own" });
      done();
    } catch (error) {
      setProblem(sentence(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="reply-form" onSubmit={(event) => event.preventDefault()} aria-busy={busy}>
      {cant && (
        <fieldset disabled={busy}>
          <legend>Which part doesn’t work?</legend>
          {things
            .toSorted((a, b) => a.start - b.start)
            .map((part, i) => {
              const out = cant.includes(part.key);
              return (
                <button
                  type="button"
                  key={part.key}
                  autoFocus={i === 0}
                  aria-pressed={out}
                  onClick={() => pick(out ? cant.filter((one) => one !== part.key) : [...cant, part.key])}
                >
                  <span>{part.title}</span>
                  <Hours part={part} />
                </button>
              );
            })}
        </fieldset>
      )}
      {isWriting && (
        <label>
          <span>A few words with your answer</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={NOTE_CHARS}
            disabled={busy}
            autoComplete="off"
            autoFocus
          />
        </label>
      )}
      {problem && (
        <p className="reply-error" role="alert">
          {problem}
        </p>
      )}
      <div className="response-actions">
        {cant ? (
          <>
            <button
              type="button"
              className="go"
              disabled={busy || !cant.length}
              onClick={() => void say("no")}
            >
              {busy
                ? "Sending reply"
                : cant.length === things.length
                  ? "No to all of it"
                  : "No to that, yes to the rest"}
            </button>
            <button type="button" className="quiet" disabled={busy} onClick={() => pick(null)}>
              Go back
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="go"
              disabled={busy}
              onClick={changing ? done : () => void say("yes")}
            >
              {busy ? "Sending reply" : changing ? "It still works" : "Yes, that works"}
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => void say("no")}>
              Sorry, no
            </button>
            {things.length > 1 && (
              <button type="button" className="quiet" disabled={busy} onClick={() => pick([])}>
                Only part of it works
              </button>
            )}
          </>
        )}
        {!isWriting && (
          <button type="button" className="quiet" disabled={busy} onClick={() => write(true)}>
            Add a few words
          </button>
        )}
      </div>
    </form>
  );
}
