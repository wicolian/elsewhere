import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { useAccount } from "../../live/account";
import { sentence } from "../../live/problem";

/** Two taps on purpose. Nothing can bring a deleted day back. */
export function Leaving() {
  const { signOut } = useAccount();
  const remove = useMutation(api.account.remove);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, tell] = useState<string | null>(null);
  const erase = async () => {
    setBusy(true);
    try {
      await remove();
      signOut();
    } catch (error) {
      tell(sentence(error));
      setBusy(false);
    }
  };
  return (
    <section className="leaving" aria-labelledby="leaving">
      <h2 id="leaving">Delete everything</h2>
      <p>This permanently deletes your days, contacts and messages.</p>
      {sure ? (
        <div className="choices">
          <button type="button" className="go" disabled={busy} onClick={() => void erase()}>
            {busy ? "Deleting" : "Delete it all now"}
          </button>
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() => {
              tell(null);
              setSure(false);
            }}
          >
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" className="quiet" onClick={() => setSure(true)}>
          Delete my account's data
        </button>
      )}
      {problem && (
        <p className="issue" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
