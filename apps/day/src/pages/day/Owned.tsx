import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useAccount } from "../../live/account";
import type { DayState, Owning } from "../../live/types";
import { appsOf, TextIt } from "./TextIt";

type Props = {
  owning: Owning;
  state: DayState;
  /** null where the page has a button of its own for it */
  phone: Owning["phone"];
};

/** The small print under a day of your own: change it, keep it, show it, delete it. */
export function Owned({ owning, state, phone }: Props) {
  const account = useAccount();
  const [here] = useLocation();
  const [sure, setSure] = useState(false);
  const [texting, setTexting] = useState(false);
  if (sure)
    return (
      <p className="owned">
        Delete this day and every message in it?
        <button type="button" className="quiet" onClick={() => void owning.forget()}>
          Delete it
        </button>
        <button type="button" className="quiet" onClick={() => setSure(false)}>
          Keep it
        </button>
      </p>
    );
  if (phone && (texting || phone.link?.state === "waiting"))
    return <TextIt phone={phone} close={() => setTexting(false)} />;
  return (
    <p className="owned">
      {phone && (
        <button type="button" className="quiet" onClick={() => setTexting(true)}>
          {phone.link ? "Linked to your phone" : `Text it from ${appsOf(phone)}`}
        </button>
      )}
      {owning.rephrase && !state.letters.length && (
        <button type="button" className="quiet" onClick={owning.rephrase}>
          Change what I said
        </button>
      )}
      {owning.calendar && (
        <button type="button" className="quiet" onClick={() => void owning.calendar!.again()}>
          Look in my calendar again
        </button>
      )}
      <Sharing owning={owning} shared={state.shared} />
      <button type="button" className="quiet" onClick={() => setSure(true)}>
        Delete it
      </button>
      {account.state === "out" && (
        <span>
          <Link href={`/sign-in?back=${encodeURIComponent(here)}`}>Sign in to keep it</Link>, or it is gone
          two days after you last open it.
        </span>
      )}
    </p>
  );
}

function Sharing({ owning, shared }: { owning: Owning; shared: boolean }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const link = await owning.share(true);
    if (!link) return;
    await navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => prompt("Copy this link", link), // the browser keeps the clipboard shut
    );
  };
  return (
    <>
      <button type="button" className="quiet" onClick={() => void share()}>
        {copied ? "Link copied. They can look, not change" : "Copy a link to show it"}
      </button>
      {shared && (
        <button
          type="button"
          className="quiet"
          onClick={() => void owning.share(false).then(() => setCopied(false))}
        >
          Stop showing it
        </button>
      )}
    </>
  );
}
