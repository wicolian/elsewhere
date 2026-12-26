import { useState } from "react";
import type { Channel } from "../../../convex/phone/photon";
import { APP } from "../../../convex/phone/wording";
import { WRITES } from "../../live/apps";
import type { OwnPhone } from "../../live/types";
import { Code } from "../../ui/Code";

type Props = { phone: OwnPhone; close(): void };

/** "WhatsApp or iMessage": people look for the app they have, and not for "your phone". */
export const appsOf = ({ apps }: OwnPhone) => apps.map((app) => APP[app]).join(" or ");

/** The way there, under the day itself. */
export function TextThis({ phone }: { phone: OwnPhone }) {
  const [open, show] = useState(false);
  const { link } = phone;
  return (
    <section
      className="text-this"
      aria-label="This day on your phone"
      // The whole form, and not only the field that has the keyboard.
      ref={(node) => {
        if (node && open) node.scrollIntoView({ block: "center" });
      }}
    >
      {open || link?.state === "waiting" ? (
        <TextIt phone={phone} close={() => show(false)} />
      ) : (
        <button type="button" className="quiet" onClick={() => show(true)}>
          <Bubble />
          {link ? `Linked to ${APP[link.app]}` : `Text this day from ${appsOf(phone)}`}
        </button>
      )}
    </section>
  );
}

const Bubble = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <path
      d="M10 3.2c4.1 0 7.2 2.8 7.2 6.4s-3.1 6.4-7.2 6.4c-.9 0-1.8-.1-2.6-.4L3.6 17l.9-3.2c-1.1-1.1-1.7-2.6-1.7-4.2 0-3.6 3.1-6.4 7.2-6.4Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

/** Your day on your phone: say which phone, send it three words, and from then on text it what goes wrong. */
export function TextIt({ phone, close }: Props) {
  const { link } = phone;
  if (!link) return <WhichPhone phone={phone} close={close} />;
  const leave = () => {
    phone.unlink();
    close();
  };
  if (link.state === "waiting") return <FirstText {...link} leave={leave} />;
  return (
    <div className="text-it">
      <p className="linked">Linked. Text it anything that goes wrong.</p>
      <button type="button" className="quiet" onClick={leave}>
        Unlink my phone
      </button>
      <button type="button" className="quiet" onClick={close}>
        Close
      </button>
    </div>
  );
}

function WhichPhone({ phone, close }: Props) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (form: HTMLFormElement, app: Channel) => {
    setAsking(true);
    setProblem(await phone.pair(app, String(new FormData(form).get("phone"))));
    setAsking(false);
  };
  return (
    <form
      className="text-it"
      onSubmit={(event) => {
        event.preventDefault();
        const { submitter } = event.nativeEvent as SubmitEvent;
        void submit(event.currentTarget, (submitter as HTMLButtonElement).value as Channel);
      }}
    >
      <label>
        Your phone number
        <input name="phone" type="tel" autoComplete="tel" placeholder="+44 7700 900123" required autoFocus />
      </label>
      {phone.apps.map((app) => (
        <button key={app} type="submit" value={app} className="go small" disabled={asking}>
          Use {APP[app]}
        </button>
      ))}
      <button type="button" className="quiet" onClick={close}>
        Never mind
      </button>
      <p role={problem ? "alert" : undefined}>
        {asking
          ? "Finding a number for you to text."
          : (problem ??
            "Text what goes wrong, and the days that still work come back in the chat. Your number is kept for that only, and deleted with the day.")}
      </p>
    </form>
  );
}

type First = { app: Channel; line: string; words: string; leave(): void };

/** The first text has to come from the phone. On a computer it gets there through its camera. */
function FirstText({ app, line, words, leave }: First) {
  const link = WRITES[app](line, words);
  return (
    <div className="text-it first">
      <Code says={link} label={`Opens ${APP[app]} on your phone, with the first text written`} />
      <div>
        <p className="linked">
          <span className="wide">Point that phone's camera at this, and press send.</span>
          <span className="narrow">Your first text is written. Open it and press send.</span>
        </p>
        <a href={link} className="go small narrow">
          Open {APP[app]}
        </a>
        <p>
          It says "{words}" and goes to {line}. The words work once, for 15 minutes.
        </p>
        <p className="ways-on">
          <b>Waiting for your text</b>
          <a href={link} className="wide" target="_blank" rel="noreferrer">
            Open {APP[app]}
          </a>
          <button type="button" className="quiet" onClick={leave}>
            Never mind
          </button>
        </p>
      </div>
    </div>
  );
}
