// Hand Dad's side to a real phone. Only his own side can make the link, and it opens once.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { orTell, type Tell } from "../../live/problem";
import { isCalm } from "../day/films";
import { keepLent, type Side } from "./side";

const Code = lazy(() => import("../../ui/Code").then((m) => ({ default: m.Code })));

export function Lend({ dad, isLent, tell }: { dad: Side; isLent: boolean; tell: Tell }) {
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
      keepLent();
    });
  const send = async () => {
    if (navigator.share && matchMedia("(pointer: coarse)").matches)
      return void navigator.share({ title: "What if?", url: link! }).catch(() => {});
    if (await orTell(tell, () => navigator.clipboard.writeText(link!))) copied(true);
  };
  // It opens below the fold of a phone, and whoever asked for it has a camera ready.
  const open = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (link) open.current?.scrollIntoView({ block: "center", behavior: isCalm() ? "auto" : "smooth" });
  }, [link]);
  if (!link)
    return (
      <div className="weekend-lend">
        <p>{isLent ? "Somebody else next to you?" : "Is somebody next to you?"}</p>
        <button type="button" className="secondary" onClick={() => void make()}>
          {isLent ? "One more phone" : "Let them be Dad"}
        </button>
      </div>
    );
  return (
    <div className="weekend-lend open" ref={open}>
      <Suspense fallback={<span className="code-square" />}>
        <Code says={link} label="A code that opens Dad’s side of the weekend" />
      </Suspense>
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
