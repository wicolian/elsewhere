// The list of the shop. It is one component: in a <World> it shows a copy, and outside of one it shows the shop itself.
import { at } from "./at";
import { useEffect, useRef, useState } from "react";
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
  // What was there from the beginning is not new.
  const [isShown, setShown] = useState(false);
  const isThere = rows !== undefined;
  useEffect(() => setShown(isThere), [isThere]);
  if (!rows) return <Blank rows={order.length} />;
  return (
    <div className={at(isCopy ? "list copy" : "list")}>
      <Titles />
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
              {...{ one, now, isNew: isShown, marks: marks?.(one) ?? [], isOpen: open === no }}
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

const Titles = () => (
  <div className={at("row titles")} aria-hidden="true">
    <span>Customer</span>
    <span>Last order</span>
    <span className={at("sum")}>Owes</span>
    <span className={at("sum")}>Monthly</span>
  </div>
);

/** The list before its customers are here, as high as it will be. */
export const Blank = ({ rows }: { rows: number }) => (
  <div className={at("list blank")} aria-busy="true">
    <Titles />
    <ol aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} />
      ))}
    </ol>
  </div>
);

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
  const beat = useBeat(JSON.stringify(one), one.orders.length, isNew);
  const last = one.orders.toSorted((a, b) => b.at - a.at)[0];
  const owed = owes(one);
  const gone = one.mails.filter(({ state }) => state === "gone").length;
  const said = [
    ...marks.map(({ kind, short }) => ({ kind, says: short })),
    ...(gone ? [{ kind: "sent", says: "Mail sent" }] : []),
    ...(hasCome ? [{ kind: "meanwhile", says: "Ordered meanwhile" }] : []),
  ];
  const names = ["one", one.removed && "removed", isOpen && "open", isAbout && "about"];
  return (
    <li className={at(names.filter(Boolean).join(" "))} data-no={one.no}>
      {beat.count > 0 && <i key={beat.count} className={at(beat.isOrder ? "beat bought" : "beat")} />}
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
            {one.removed && one.into === null && !marks.length
              ? "Not on the list any more"
              : (one.note ?? one.town)}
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

/** Counts how often a row has changed on the screen, so that it can light up each time, and why it did. */
function useBeat(now: string, orders: number, isNew: boolean) {
  const was = useRef({ now, orders, count: isNew ? 1 : 0, isOrder: isNew });
  if (was.current.now !== now)
    was.current = { now, orders, count: was.current.count + 1, isOrder: orders > was.current.orders };
  return was.current;
}
