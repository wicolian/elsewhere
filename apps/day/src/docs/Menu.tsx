import { useEffect, useRef } from "react";
import { Link } from "wouter";
import { GROUPS } from "./pages";

export function PageList({ here }: { here: string }) {
  return GROUPS.map(({ name, pages }) => (
    <section key={name}>
      <h2>{name}</h2>
      <ul>
        {pages.map(({ path, name }) => (
          <li key={path}>
            <Link href={path} aria-current={path === here ? "page" : undefined}>
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));
}

/** The same list on a small screen, one tap away. */
export function Menu({ here }: { here: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => sheet.current?.close(), [here]);
  return (
    <>
      <button type="button" className="open-menu" onClick={() => sheet.current?.showModal()}>
        Menu
      </button>
      <dialog ref={sheet} className="menu" aria-label="Docs menu">
        <button type="button" className="shut" onClick={() => sheet.current?.close()}>
          Close
        </button>
        <nav aria-label="Docs">
          <PageList here={here} />
        </nav>
      </dialog>
    </>
  );
}
