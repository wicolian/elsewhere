import { at } from "./at";
import { useEffect, useRef } from "react";
import type { Listed } from "../../../convex/shop/counter";
import { count, dollars, list } from "../../../convex/shop/words";
import type { Kept } from "./Inside";

/** What just became real, and what came in while nobody was looking. */
export function KeptNote({ kept, rows, onNext }: { kept: Kept; rows: Listed[]; onNext: () => void }) {
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => top.current?.focus({ preventScroll: true }), []);
  const came = rows
    .flatMap((one) => one.orders.map((order) => ({ ...order, name: one.name })))
    .filter(({ no }) => kept.came.includes(no));
  return (
    <section className={at("ask kept")}>
      <h1 ref={top} tabIndex={-1}>
        Now it is real.
      </h1>
      <p>
        {kept.changed ? `${count(kept.changed, "row")} changed in one go. ` : "Nothing had to change. "}
        {kept.sent > 0 && `${count(kept.sent, "mail or refund", "mails and refunds")} left, once each.`}
      </p>
      {!!kept.left?.length && (
        <p>Left out: {kept.left.map((one) => one[0]!.toLowerCase() + one.slice(1)).join(", ")}.</p>
      )}
      {came.length > 0 && (
        <div className={at("came")}>
          <h2>
            {count(came.length, "order")} came in meanwhile. {came.length === 1 ? "It is" : "They are"} still
            here.
          </h2>
          <ul>
            {came.map(({ no, what, price, name }) => (
              <li key={no}>
                <b>{name}</b> <span>{what}</span> <span>{dollars(price)}</span>
              </li>
            ))}
          </ul>
          <p>The copy was made before, and knew nothing of {came.length === 1 ? "it" : "them"}.</p>
          {kept.stay.length > 0 && (
            <p>
              The copy had removed {list(kept.stay)}. {kept.stay.length === 1 ? "That order" : "Those orders"}{" "}
              came later, so {kept.stay.length === 1 ? "that customer stays" : "they stay"}.
            </p>
          )}
        </div>
      )}
      <button type="button" className={at("go")} onClick={onNext}>
        Try something else
      </button>
    </section>
  );
}
