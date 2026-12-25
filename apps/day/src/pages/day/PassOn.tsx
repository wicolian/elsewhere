import { useState } from "react";
import { WRITES } from "../../live/apps";
import type { Letter } from "../../live/types";
import { inside } from "./words";

/**
 * On your own day you send the messages yourself, with whatever you use to talk to that person. For somebody you keep in
 * your account it opens there, addressed and written. Otherwise the phone asks where to send it.
 */
export function PassOn({ name, letter }: { name: string; letter: Letter }) {
  const [copied, setCopied] = useState(false);
  const words = letter.asks ? `${letter.text}\n\n${letter.link}` : letter.text;
  const { phone, email } = letter.reach ?? {};
  const elsewhere = async () => {
    if (navigator.share) return navigator.share({ text: words }).catch(() => undefined); // they closed the sheet
    await navigator.clipboard.writeText(words);
    setCopied(true);
  };
  return (
    <span className="ways-on">
      {phone && (
        <>
          <a href={WRITES.imessage(phone, words)}>Text {inside(name)}</a>
          <a href={WRITES.whatsapp(phone, words)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </>
      )}
      {email && (
        <a
          href={`mailto:${email}?subject=${encodeURIComponent("A change of plan")}&body=${encodeURIComponent(words)}`}
        >
          Email
        </a>
      )}
      <button type="button" className="quiet" onClick={() => void elsewhere()}>
        {copied
          ? "Copied. Paste it in a message"
          : phone || email
            ? "Another way"
            : `Send to ${inside(name)}`}
      </button>
    </span>
  );
}
