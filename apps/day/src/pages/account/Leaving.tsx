import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { useAccount } from "../../live/account";

/** Deleting everything takes two taps on purpose: it cannot be undone. */
export function Leaving() {
  const { signOut } = useAccount();
  const remove = useMutation(api.account.remove);
  const [sure, setSure] = useState(false);
  return (
    <section className="leaving" aria-labelledby="leaving">
      <h2 id="leaving">Delete everything</h2>
      <p>Your days, your people and every message, gone from our database for good.</p>
      {sure ? (
        <div className="acts">
          <button type="button" className="go no" onClick={() => remove().then(signOut)}>
            Delete it all now
          </button>
          <button type="button" className="quiet" onClick={() => setSure(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" className="quiet" onClick={() => setSure(true)}>
          Delete my account's data
        </button>
      )}
    </section>
  );
}
