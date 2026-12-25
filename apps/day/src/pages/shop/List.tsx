// The list of the shop. It is one component: in a <World> it shows a copy, and outside of one it shows the shop itself.
import { at } from "./at";
import { useRef } from "react";
import { useQuery, useWorld } from "convex-elsewhere/react";
import { api } from "../../../convex/_generated/api";
import type { Listed } from "../../../convex/shop/counter";
import { dollars } from "../../../convex/shop/words";
import { visitor } from "../../live/visitor";
import { ago, owes, type Mark } from "./deeds";
import { Person } from "./Person";

type Rows = {
  /** The customers in the order of the real list, so that a row is on the same line everywhere. */
  order: number[];
  now: number;
  open: number | null;
  onOpen: (no: number | null) => void;
  marks?: (one: Listed) => Mark[];
  /** Customers a sentence next to the list is about. */
  about?: number[];
  /** Orders that came in while the copies were open. */
  came?: number[];
};

export function List({ order, now, open, onOpen, marks, about, came = [] }: Rows) {
  const isCopy = useWorld() !== null;
  const rows = useQuery(api.shop.counter.view, { visitor: visitor() });
  const isFirst = useRef(true);
  if (!rows) return <div className={at("list")} aria-busy="true" />;
  const wasFirst = isFirst.current;
  isFirst.current = false;
  return (
    <div className={at(isCopy ? "list copy" : "list")}>
      <div className={at("row titles")} aria-hidden="true">
        <span>Customer</span>
        <span>Last order</span>
        <span className={at("sum")}>Owes</span>
        <span className={at("sum")}>Monthly</span>
      </div>
      <ol>
        {order.map((no) => {
          const one = rows.find((row) => row.no === no);
          if (!one)
            return (
              <li key={no} className={at("later")}>
                Came in later
              </li>
            );
          return (
            <Row
              key={no}
              {...{ one, now, isNew: !wasFirst, marks: marks?.(one) ?? [], isOpen: open === no }}
              isAbout={!!about?.includes(no)}
              hasCome={one.orders.some((order) => came.includes(order.no))}
              onOpen={() => onOpen(open === no ? null : no)}
            />
          );
        })}
      </ol>
    </div>
  );
}

type One = {
  one: Listed;
  now: number;
  isNew: boolean;
  isOpen: boolean;
  isAbout: boolean;
  hasCome: boolean;
  marks: Mark[];
  onOpen: () => void;
};

function Row({ one, now, isNew, isOpen, isAbout, hasCome, marks, onOpen }: One) {
  const beat = useBeat(JSON.stringify(one), isNew);
  const last = one.orders.toSorted((a, b) => b.at - a.at)[0];
  const owed = owes(one);
  const gone = one.mails.filter(({ state }) => state === "gone").length;
  const said = [
    ...marks.map(({ kind, short }) => ({ kind, says: short })),
    ...(gone ? [{ kind: "sent", says: "Mail sent" }] : []),
    ...(hasCome ? [{ kind: "came", says: "Ordered meanwhile" }] : []),
  ];
  const names = ["one", one.removed && "removed", isOpen && "open", isAbout && "about"];
  return (
    <li className={at(names.filter(Boolean).join(" "))} id={undefined} data-no={one.no}>
      {beat > 0 && <i key={beat} className={at("beat")} />}
      <button type="button" className={at("row")} aria-expanded={isOpen} onClick={onOpen}>
        <span className={at("who")}>
          <span className={at("name")}>
            <b>{one.name}</b>
            {said.map(({ kind, says }) => (
              <em key={says} className={at(kind)}>
                {says}
              </em>
            ))}
          </span>
          <small>
            {one.removed && one.into === null ? "Not on the list any more" : (one.note ?? one.town)}
          </small>
        </span>
        <span className={at("last")}>
          {last ? (
            <>
              <span>{last.what}</span>
              <small>
                {last.refunded
                  ? `${dollars(last.refunded)} back`
                  : last.state === "waiting" && now - last.at > 86_400_000
                    ? `Waiting ${ago(last.at, now).replace(" ago", "")}`
                    : ago(last.at, now)}
              </small>
            </>
          ) : (
            <small>Nothing yet</small>
          )}
        </span>
        <span className={at("sum")}>{owed ? dollars(owed) : ""}</span>
        <span className={at("sum")}>{one.subscription ? dollars(one.subscription.monthly) : ""}</span>
      </button>
      {isOpen && <Person one={one} now={now} />}
    </li>
  );
}

/** Counts how often a row has changed on the screen, so that it can light up each time. */
function useBeat(now: string, isNew: boolean): number {
  const was = useRef({ now, beat: isNew ? 1 : 0 });
  if (was.current.now !== now) was.current = { now, beat: was.current.beat + 1 };
  return was.current.beat;
}
