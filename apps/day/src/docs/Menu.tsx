import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { GROUPS, PAGES } from "./pages";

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
  const [index, setIndex] = useState(false);
  const parts =
    PAGES.find((page) => page.path === here)?.sections.filter((section) => section.depth === 2) ?? [];
  const open = (onThisPage: boolean) => {
    setIndex(onThisPage);
    sheet.current?.showModal();
    sheet.current?.scrollTo(0, 0);
  };
  useEffect(() => sheet.current?.close(), [here]);
  return (
    <>
      {parts.length > 2 && (
        <button type="button" className="open-menu on-page" onClick={() => open(true)}>
          On this page
        </button>
      )}
      <button type="button" className="open-menu" onClick={() => open(false)}>
        Menu
      </button>
      <dialog
        ref={sheet}
        className="menu"
        aria-label={index ? "On this page" : "Docs menu"}
        onClick={(e) => {
          if (e.target === sheet.current || (e.target as HTMLElement).closest("a")) sheet.current?.close();
        }}
      >
        <button type="button" className="shut quiet" onClick={() => sheet.current?.close()}>
          Close
        </button>
        {index ? (
          <nav aria-label="On this page">
            <section>
              <h2>On this page</h2>
              <ul>
                {parts.map(({ id, title }) => (
                  <li key={id}>
                    <a href={`#${id}`}>{title}</a>
                  </li>
                ))}
              </ul>
            </section>
          </nav>
        ) : (
          <nav aria-label="Docs">
            <PageList here={here} />
          </nav>
        )}
      </dialog>
    </>
  );
}
