import { useState } from "react";
import type { Channel } from "../../../convex/phone/photon";
import { APP } from "../../../convex/phone/wording";
import { WRITES } from "../../live/apps";
import type { OwnPhone } from "../../live/types";
import { Code } from "../../ui/Code";

type Props = { phone: OwnPhone; close(): void };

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
