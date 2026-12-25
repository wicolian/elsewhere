import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLocation } from "wouter";
import { around, find, wordsIn } from "./find";
import { PAGES } from "./pages";

const COMMAND = /Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

/** Finds a part of the docs by its words. Opens with / or Cmd K, and is worked with the arrow keys and Enter. */
export function Find() {
  const box = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState("");
  const [picked, setPicked] = useState(0);
  const [, go] = useLocation();
  const list = useId();
  const found = useMemo(() => find(PAGES, asked), [asked]);

  const open = () => {
    if (box.current?.open) return;
    setAsked("");
    setPicked(0);
    box.current?.showModal();
  };
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
      const slash = event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey;
      const command = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      if ((!slash && !command) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      open();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const visit = (path: string) => {
    box.current?.close();
    go(path);
    // Another part of the page that is open already: nothing new arrives, so scroll here.
    const part = path.split("#")[1];
    requestAnimationFrame(() => (part ? document.getElementById(part)?.scrollIntoView() : scrollTo(0, 0)));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && found.length) {
      event.preventDefault();
      setPicked((picked + step + found.length) % found.length);
    }
    if (event.key === "Enter" && !event.nativeEvent.isComposing && found[picked]) {
      event.preventDefault();
      visit(found[picked].path);
    }
  };

  return (
    <>
      <button type="button" className="open-find" onClick={open} aria-keyshortcuts="/ Meta+K Control+K">
        <svg
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="7" />
          <path d="m16 16 5 5" strokeLinecap="round" />
        </svg>{" "}
        Find <kbd>/</kbd>
      </button>
      <dialog
        ref={box}
        className="find"
        aria-label="Find in the docs"
        onClick={(event) => event.target === box.current && box.current.close()}
      >
        <div className="asked">
          <input
            inputMode="search"
            role="combobox"
            aria-label="Find in the docs"
            aria-expanded={found.length > 0}
            aria-controls={list}
            aria-activedescendant={found[picked] && `${list}-${picked}`}
            autoComplete="off"
            spellCheck={false}
            placeholder="A word, like clash or merge"
            value={asked}
            onKeyDown={onKeyDown}
            onChange={(event) => {
              setAsked(event.target.value);
              setPicked(0);
            }}
          />
          <button type="button" className="quiet" onClick={() => box.current?.close()}>
            Close
          </button>
        </div>
        <ul id={list} role="listbox" aria-label="Found">
          {found.map((one, i) => (
            <li
              key={one.path + i}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === picked}
              ref={i === picked ? (row) => row?.scrollIntoView({ block: "nearest" }) : undefined}
              onClick={() => visit(one.path)}
              onPointerMove={() => setPicked(i)}
            >
              <b>
                <Marked text={one.title} asked={asked} />
              </b>
              {one.title !== one.page && <span>{one.page}</span>}
              <p>
                <Marked text={around(one.words, asked)} asked={asked} />
              </p>
            </li>
          ))}
        </ul>
        <p className="none" role="status">
          {asked && !found.length
            ? "Nothing has all of these words. Try fewer, or another one."
            : asked
              ? ""
              : `Opens any time with / or ${COMMAND}.`}
        </p>
      </dialog>
    </>
  );
}

function Marked({ text, asked }: { text: string; asked: string }) {
  const words = wordsIn(asked).map((word) => word.replace(/\./g, "\\."));
  if (!words.length) return text;
  const pieces = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${words.join("|")})`, "iu"));
  return pieces.map((piece, i) => (i % 2 ? <mark key={i}>{piece}</mark> : piece));
}
