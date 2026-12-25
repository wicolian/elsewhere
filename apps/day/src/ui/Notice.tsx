import { useEffect } from "react";

/** One sentence at the foot of the screen, for when something was refused. */
export function Notice({ says, close }: { says: string | null; close(): void }) {
  useEffect(() => {
    if (!says) return;
    const gone = setTimeout(close, 7000);
    return () => clearTimeout(gone);
  }, [says, close]);
  return (
    <div className="notice" role="alert">
      {says && (
        <p>
          {says}{" "}
          <button type="button" className="quiet" onClick={close}>
            Close
          </button>
        </p>
      )}
    </div>
  );
}
