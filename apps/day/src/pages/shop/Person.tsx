// One customer, opened. What you press here is what the agents press: the same mutations, in the copy or for real.
import { at } from "./at";
import { useState } from "react";
import { useMutation, useWorld } from "convex-elsewhere/react";
import { api } from "../../../convex/_generated/api";
import type { Listed } from "../../../convex/shop/counter";
import { dollars } from "../../../convex/shop/words";
import { visitor } from "../../live/visitor";
import { ago } from "./deeds";
import { sorry } from "./sorry";

const { counter, post } = api.shop;

export function Person({ one, now }: { one: Listed; now: number }) {
  const me = { visitor: visitor(), customer: one.no };
  const isCopy = useWorld() !== null;
  const [note, setNote] = useState(one.note ?? "");
  const [trouble, setTrouble] = useState<string | null>(null);
  const change = useMutation(counter.changeCustomer),
    remove = useMutation(counter.removeCustomers),
    putBack = useMutation(counter.putBack),
    end = useMutation(counter.endSubscription),
    forgive = useMutation(counter.forgiveInvoice),
    takeBack = useMutation(post.takeBack);
  const does = (what: () => Promise<unknown>) => () => {
    setTrouble(null);
    what().catch((error: unknown) => setTrouble(sorry(error)));
  };
  const invoice = one.invoices.find(({ state }) => state === "open");
  const mails = one.mails.filter(({ state }) => state !== "dropped");
  const isHeld = (rows: { state: string }[]) => rows.some(({ state }) => state === "held");

  return (
    <div className={at("person")}>
      <div className={at("facts")}>
        <p>
          {one.email ?? "No email"}
          <br />
          {one.town}, customer {one.no}
        </p>
        <ul>
          {one.orders.map(({ no, what, price, at, state, refunded }) => (
            <li key={no}>
              <span>{what}</span>
              <span>
                {dollars(price)},{" "}
                {refunded ? `${dollars(refunded)} back` : state === "waiting" ? "waiting" : ago(at, now)}
              </span>
            </li>
          ))}
        </ul>
        {mails.map(({ id, text, state }) => (
          <blockquote key={id} className={at(state)}>
            {text}
          </blockquote>
        ))}
      </div>
      <div className={at("acts")}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            does(() => change({ ...me, note }))();
          }}
        >
          <input
            value={note}
            maxLength={200}
            aria-label={`Note about ${one.name}`}
            placeholder="Add a note"
            onChange={(event) => setNote(event.target.value)}
          />
          {note !== (one.note ?? "") && <button className={at("secondary small")}>Save note</button>}
        </form>
        {one.removed ? (
          one.into === null && (
            <button type="button" className={at("secondary small")} onClick={does(() => putBack(me))}>
              Put back
            </button>
          )
        ) : (
          <button
            type="button"
            className={at("secondary small")}
            onClick={does(() => remove({ visitor: me.visitor, customers: [one.no] }))}
          >
            Remove
          </button>
        )}
        {isCopy && isHeld(mails) && (
          <button
            type="button"
            className={at("secondary small")}
            onClick={does(() => takeBack({ ...me, what: "mails" }))}
          >
            Do not send
          </button>
        )}
        {isCopy && isHeld(one.refunds) && (
          <button
            type="button"
            className={at("secondary small")}
            onClick={does(() => takeBack({ ...me, what: "refunds" }))}
          >
            Do not refund
          </button>
        )}
        {one.subscription && (
          <button type="button" className={at("secondary small")} onClick={does(() => end(me))}>
            End subscription
          </button>
        )}
        {invoice && (
          <button
            type="button"
            className={at("secondary small")}
            onClick={does(() => forgive({ visitor: me.visitor, invoice: invoice.no }))}
          >
            Forgive {dollars(invoice.amount)}
          </button>
        )}
        {trouble && <p role="alert">{trouble}</p>}
      </div>
    </div>
  );
}
