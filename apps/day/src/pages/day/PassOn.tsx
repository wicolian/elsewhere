import { inside, upper } from "day-rules";
import { useState } from "react";
import { WRITES } from "../../live/apps";
import type { Letter } from "../../live/types";

type Props = {
  name: string;
  letter: Letter;
  /** it is on its way to them */ sent(): void;
  /** what they told you themselves */ said(yes: boolean): void;
};

/**
 * On your own day you send the messages yourself, with whatever you use to talk to that person. For somebody you keep in
 * your account it opens there, addressed and written. Otherwise the phone asks where to send it.
 */
export function PassOn({ name, letter, sent, said }: Props) {
  const [copied, setCopied] = useState(false);
  const [again, setAgain] = useState(false);
  const words = letter.asks && letter.link ? `${letter.text}\n\n${letter.link}` : letter.text;
  const { phone, email } = letter.reach ?? {};
  const elsewhere = async () => {
    if (typeof navigator.share === "function") {
      // They may close the sheet without sending anything.
      await navigator.share({ text: words }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(words);
      setCopied(true);
    } catch {
      prompt("Copy this message", words);
    }
  };
  if (letter.passed && !again)
    return (
      <span className="ways-on">
        {letter.asks && (
          <>
            <button type="button" className="go small" onClick={() => said(true)}>
              {upper(inside(name))} said yes
            </button>
            <button type="button" className="quiet" onClick={() => said(false)}>
              Said no
            </button>
          </>
        )}
        <button type="button" className="quiet" onClick={() => setAgain(true)}>
          Send it again
        </button>
      </span>
    );
  return (
    <span className="ways-on">
      {phone && (
        <>
          <a className="go small" href={WRITES.imessage(phone, words)}>
            Text {inside(name)}
          </a>
          <a href={WRITES.whatsapp(phone, words)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </>
      )}
      {email && (
        <a
          className={phone ? "" : "go small"}
          href={`mailto:${email}?subject=${encodeURIComponent("A change of plan")}&body=${encodeURIComponent(words)}`}
        >
          Email
        </a>
      )}
      <button
        type="button"
        className={phone || email ? "quiet" : "go small"}
        onClick={() => void elsewhere()}
      >
        {copied
          ? "Copied. Paste it in a message"
          : phone || email
            ? "Another way"
            : typeof navigator.share === "function"
              ? `Share with ${inside(name)}`
              : "Copy message"}
      </button>
      {!letter.passed && (
        <button className="quiet" onClick={sent}>
          I sent it
        </button>
      )}
    </span>
  );
}
