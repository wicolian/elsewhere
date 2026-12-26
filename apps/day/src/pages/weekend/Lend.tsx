// Hand Dad's side to a real phone. Only his own side can make the link, and it opens once.
import { useEffect, useRef, useState } from "react";
import { orTell, type Tell } from "../../live/problem";
import { Code } from "../../ui/Code";
import type { Side } from "./side";

export function Lend({ dad, isPlayed, tell }: { dad: Side; isPlayed: boolean; tell: Tell }) {
  const [link, set] = useState<string | null>(null);
  const [isCopied, copied] = useState(false);
  const { phones } = dad.seen!;
  // The link is used up the moment somebody else is there.
  const before = useRef(phones);
  useEffect(() => {
    if (phones > before.current) set(null);
    before.current = phones;
  }, [phones]);
  const make = () =>
    orTell(tell, async () => {
      copied(false);
      set(`${location.origin}/what-if/${await dad.act.link()}`);
    });
  const send = async () => {
    if (navigator.share && matchMedia("(pointer: coarse)").matches)
      return void navigator.share({ title: "What if?", url: link! }).catch(() => {});
    if (await orTell(tell, () => navigator.clipboard.writeText(link!))) copied(true);
  };
  const isLent = phones > 1 && !isPlayed;
  if (!link)
    return (
      <div className="weekend-lend">
        <p>
          {isLent
            ? "Dad’s side is on another phone. Drag something, then show Dad."
            : "Is somebody next to you?"}
        </p>
        <button type="button" className="secondary" onClick={() => void make()}>
          {isLent ? "One more phone" : "Let them be Dad"}
        </button>
      </div>
    );
  return (
    <div className="weekend-lend open">
      <Code says={link} label="A code that opens Dad’s side of the weekend" />
      <div>
        <p>
          <b>Scan it, and that phone is Dad’s.</b> It opens once, without an account.
        </p>
        <button type="button" className="secondary" onClick={() => void send()}>
          {isCopied ? "Copied" : "Send the link instead"}
        </button>
      </div>
    </div>
  );
}
