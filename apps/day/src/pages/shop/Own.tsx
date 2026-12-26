// Your own AI in the shop: the address it comes in by, and what it does in its copy while you watch.
import { at } from "./at";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { count } from "../../../convex/shop/words";
import { visitor } from "../../live/visitor";
import { Inside, type Kept } from "./Inside";
import { sorry } from "./sorry";

type Guest = NonNullable<FunctionReturnType<typeof api.shop.guest.now>>;

const KEY = "elsewhere.guest";
/** The server knows an address only by its fingerprint, so this browser is the only one that can show it again. */
let mine: { guest: string; path: string } | null = null;
function pathOf(guest: string): string | null {
  try {
    mine ??= JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {} // storage is blocked: the address lasts as long as this tab
  return mine?.guest === guest ? mine.path : null;
}
export function useInvite() {
  const invite = useMutation(api.shop.guest.invite);
  return async () => {
    mine = await invite({ visitor: visitor() });
    try {
      localStorage.setItem(KEY, JSON.stringify(mine));
    } catch {}
  };
}

/** The server answers under the address of the site, and in development next to it. */
const { DEV, VITE_CONVEX_SITE_URL } = import.meta.env;
const addressOf = (path: string) => `${DEV ? VITE_CONVEX_SITE_URL : location.origin}/api${path}`;

const PROGRAMS: { name: string; takes: (address: string) => string; how: string }[] = [
  {
    name: "Claude",
    takes: (address) => address,
    how: "Open Customize, then Connectors. Add a custom connector and paste this. It needs no sign-in.",
  },
  {
    name: "ChatGPT",
    takes: (address) => address,
    how: "Open Settings, then Apps, and turn on developer mode. Create an app, paste this and pick no authentication.",
  },
  {
    name: "Cursor",
    takes: (address) => JSON.stringify({ mcpServers: { "third-drawer": { url: address } } }),
    how: "Paste this into the file .cursor/mcp.json of a project, then turn it on in the settings.",
  },
  {
    name: "Claude Code",
    takes: (address) => `claude mcp add --transport http third-drawer ${address}`,
    how: "Paste this into a terminal, then start Claude Code in the same folder.",
  },
];
const SAY = "Clean up the customer list of The Third Drawer, then ask me.";

/** Programs call themselves all kinds of things, and anybody can write anything there. We only show names we know. */
const nameOf = (client: string | null) =>
  /claude.?code/i.test(client ?? "")
    ? "Claude Code"
    : /claude|anthropic/i.test(client ?? "")
      ? "Claude"
      : /chatgpt|openai/i.test(client ?? "")
        ? "ChatGPT"
        : /cursor/i.test(client ?? "")
          ? "Cursor"
          : "your AI";
const first = (words: string) => words[0]!.toUpperCase() + words.slice(1);

/** Before it is here, and after its copy was thrown away. */
export function Own({ own, now }: { own: Guest; now: number }) {
  const invite = useInvite(),
    cancel = useMutation(api.shop.guest.cancel);
  const [program, setProgram] = useState(PROGRAMS[0]!);
  const [trouble, setTrouble] = useState<string | null>(null);
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => top.current?.focus({ preventScroll: true }), []);

  const isOver = own.expiresAt <= now,
    path = pathOf(own.guest);
  const does = (what: () => Promise<unknown>) => () => {
    setTrouble(null);
    what().catch((error: unknown) => setTrouble(sorry(error)));
  };
  return (
    <section className={at("ask own")}>
      <h1 ref={top} tabIndex={-1}>
        {own.wasThrown ? "That never happened." : "Let your own AI loose in here."}
      </h1>
      <p>
        {own.wasThrown
          ? "Tell your AI to start over, and it gets a new copy."
          : "It gets a live copy of this shop. Only you can make it real."}
      </p>
      {isOver || !path ? (
        <div className={at("again")}>
          <p>{isOver ? "The address ran out." : "We show an address only once, where it was made."}</p>
          <button type="button" className={at("go")} onClick={does(invite)}>
            Get a new address
          </button>
        </div>
      ) : (
        <>
          <div className={at("ready")} role="group" aria-label="Which AI is it?">
            {PROGRAMS.map((one) => (
              <button
                key={one.name}
                type="button"
                aria-pressed={one === program}
                onClick={() => setProgram(one)}
              >
                {one.name}
              </button>
            ))}
          </div>
          <ToCopy
            key={program.name}
            label={`For ${program.name}`}
            text={program.takes(addressOf(path))}
            how={program.how}
            isFirst
          />
          <ToCopy label="Then tell it" text={SAY} />
          <p className={at("tick")} role="status">
            <i />
            <span>
              Waiting for {nameOf(own.client)}. The address is a secret and works for{" "}
              {count(Math.max(1, Math.floor((own.expiresAt - now) / 60_000)), "more minute", "more minutes")}.
            </span>
          </p>
        </>
      )}
      {trouble && <p role="alert">{trouble}</p>}
      <button
        type="button"
        className={at("secondary small")}
        onClick={does(() => cancel({ visitor: visitor() }))}
      >
        {own.wasThrown ? "Done" : "Never mind"}
      </button>
    </section>
  );
}

type Copied = { label: string; text: string; how?: string; isFirst?: boolean };
function ToCopy({ label, text, how, isFirst }: Copied) {
  const [isCopied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isCopied) return;
    const soon = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(soon);
  }, [isCopied]);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => field.current?.select(), // the browser keeps the clipboard shut
    );
  return (
    <div className={at("copyable")}>
      <label>
        {label}
        <input ref={field} readOnly value={text} onFocus={(event) => event.target.select()} />
      </label>
      <button type="button" className={at(isFirst ? "go" : "secondary")} onClick={() => void copy()}>
        <span aria-live="polite">{isCopied ? "Copied" : "Copy"}</span>
      </button>
      {how && <small>{how}</small>}
    </div>
  );
}

type Props = {
  own: Guest;
  order: number[];
  now: number;
  open: number | null;
  onOpen: (no: number | null) => void;
  onKept: (kept: Kept) => void;
};

/** It is here. This is its copy, as it changes. */
export function OwnInside({ own, now, ...rest }: Props) {
  const me = { visitor: visitor() };
  // From `convex/react`, so these run for real. Inside a copy nobody can decide about the copy.
  const keep = useMutation(api.shop.guest.keep),
    throwAway = useMutation(api.shop.guest.throwAway);
  const name = nameOf(own.client),
    last = own.calls.at(-1);
  return (
    <div className={at("side")}>
      <p className={at("asked")}>
        <span role="status">
          {first(name)} is here. The shop does not feel a thing.
          <small>
            {own.expiresAt <= now
              ? "Its time is over. What it did is still yours to decide."
              : last
                ? wordsFor(last)
                : `Now tell it: ${SAY}`}
          </small>
        </span>
      </p>
      <Inside
        {...{ ...rest, now }}
        agent={{ name, state: "done", said: own.asked, calls: [] }}
        nothing="Nothing is different in here yet."
        keep={(settle) => keep({ ...me, seen: own.moves, ...(settle && { settle }) })}
        other={{ says: "Throw it away", go: () => void throwAway(me) }}
      />
    </div>
  );
}

/** The shop's own answers are sentences already. */
function wordsFor({ tool, says, ok }: Guest["calls"][number]): string {
  if (!ok) return `Was told no: ${says}`;
  if (tool === "customers") return "Read the customer list.";
  if (tool === "what_changed") return "Looked at what it did.";
  if (tool === "ask_a_person") return "Asks you to make it real.";
  return says;
}
