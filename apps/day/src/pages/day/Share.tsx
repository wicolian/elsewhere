import { useState } from "react";
import { START } from "../home/pitch";

/** The sample day once more, for somebody else: with the phone's own sheet, or as a link to paste. */
export function Share() {
  const [copied, setCopied] = useState(false);
  const link = location.origin + START.href;
  const share = async () => {
    // They may close the sheet without sending anything.
    if (typeof navigator.share === "function")
      return navigator.share({ title: "Elsewhere", url: link }).catch(() => undefined);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      prompt("Copy this link", link);
    }
  };
  return (
    <button type="button" className="quiet" onClick={() => void share()}>
      <span role="status">{copied ? "Link copied" : "Send this to a friend"}</span>
    </button>
  );
}
