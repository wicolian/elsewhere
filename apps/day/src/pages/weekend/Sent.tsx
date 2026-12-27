// The toy goes to a real person. They get a link, and what they answer is here the moment they tap it, said by the other toy.
import { useAction, useQuery } from "convex/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Toy } from "../../live/types";
import type { Voice } from "../../live/speech/useVoice";
import { visitor } from "../../live/visitor";
import { keep as write, read } from "./side";
import { Talker } from "./Talker";

const Code = lazy(() => import("../../ui/Code").then((m) => ({ default: m.Code })));
export const otherToy = (toy: Toy): Toy => (toy === "pink" ? "blue" : "pink");

const KEY = "elsewhere.toy";
type Kept = { token: string; isSeen: boolean };
/** The toy they sent last. This browser remembers it: a real person may answer an hour later, and this weekend is over by then. */
export function useSent() {
  const [kept, set] = useState(() => read<Kept>(KEY));
  const toy = useQuery(api.weekend.ask.view, kept ? { token: kept.token } : "skip");
  const keep = (next: Kept | null) => {
    set(next);
    write(KEY, next);
  };
  return {
    sent: kept && toy ? { ...toy, ...kept } : null,
    keep: (token: string) => keep({ token, isSeen: false }),
    see: () => kept && keep({ ...kept, isSeen: true }),
    forget: () => keep(null),
  };
}
export type SentToy = NonNullable<ReturnType<typeof useSent>["sent"]>;

/** They have answered. It says so by itself when you were there to see it. Whoever answered hears it, too. */
type Props = { sent: Pick<SentToy, "toy" | "token">; voice: Voice; isNews: boolean };
export function Answered({ sent, voice, isNews }: Props) {
  const say = useAction(api.weekend.ask.aloud);
  const [isMute, mute] = useState(false);
  const hear = () =>
    void voice.say(() => say({ token: sent.token, visitor: visitor() })).catch(() => mute(true));
  const said = useRef(false);
  useEffect(() => {
    if (!isNews || said.current) return;
    said.current = true;
    // Answered in another tab of theirs: it speaks over there.
    if (!document.hidden) hear();
  }, [isNews]);
  return <Talker toy={otherToy(sent.toy)} voice={voice} play={isMute ? undefined : "Hear it"} hear={hear} />;
}

export function Waiting({ sent }: { sent: SentToy }) {
  // A page of its own for the card in a chat, and the key behind the #, where no server gets to see it.
  const link = `${location.origin}/toy.html#${sent.token}`;
  const [isCopied, copied] = useState(false);
  const canShare = !!navigator.share && matchMedia("(pointer: coarse)").matches;
  const send = () =>
    canShare
      ? void navigator.share({ title: "A toy has a question for you", url: link }).catch(() => {})
      : void navigator.clipboard.writeText(link).then(
          () => copied(true),
          () => {},
        );
  return (
    <div className="toy-out">
      {!canShare && (
        <Suspense fallback={<span className="code-square" />}>
          <Code says={link} label="A code that opens the toy on a phone" />
        </Suspense>
      )}
      <div>
        <p>{canShare ? "Send it to anybody." : "Scan it with your phone, or send the link to anybody."}</p>
        <div className="toy-ways">
          <button type="button" className="go" onClick={send}>
            {canShare ? "Send the link" : isCopied ? "Copied" : "Copy the link"}
          </button>
          {!canShare && (
            <a className="quiet" href={link} target="_blank" rel="noreferrer">
              Open it here
            </a>
          )}
        </div>
        <p className="toy-news" role="status">
          <i className={sent.isOpened ? "is-here" : undefined} aria-hidden="true" />
          {sent.isOpened ? "They have it open." : "Their answer shows up here."}
        </p>
      </div>
    </div>
  );
}
