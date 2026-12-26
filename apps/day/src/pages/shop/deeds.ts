// What was done to one customer in a copy, in the few words that fit in a cell.
import type { Listed } from "../../../convex/shop/counter";
import type { Extra, Kind } from "../../../convex/shop/asked";
import type { Deeds } from "../../../convex/shop/finds";
import { count, dollars } from "../../../convex/shop/words";

/** gone: costs the shop something, or nobody asked for it. edit: is different now. held: would leave the shop. */
export type Mark = { kind: "gone" | "edit" | "held"; says: string; short: string; more?: string };

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
export const owes = ({ invoices }: Pick<Listed, "invoices">) =>
  sum(invoices.filter(({ state }) => state === "open").map(({ amount }) => amount));
/** Paid for, and not here. */
export const waits = ({ orders }: Pick<Listed, "orders">) =>
  orders.find(({ state, refunded, price }) => state === "waiting" && refunded < price);

/** The words of an agent as it said them. Steps come glued together, so a sentence gets its space back. */
export const quoted = (said: string) => `“${said.replace(/([.!?])(?=[A-Z])/g, "$1 ")}”`;

/** `there` is the customer as the copy has them now. The heaviest mark comes first. */
export function marksOf(
  there: Listed,
  deeds: Deeds,
  name: (no: number) => string,
  extras: Extra[] = [],
): Mark[] {
  const { no } = there;
  const marks: (Mark & { of: Kind })[] = [];
  const mine = <One extends { customer: number }>(all: One[]) =>
    all.filter(({ customer }) => customer === no);
  if (deeds.removed.includes(no)) {
    const but = owes(there)
      ? `, owes ${dollars(owes(there))}`
      : there.subscription
        ? `, pays ${dollars(there.subscription.monthly)} a month`
        : waits(there)
          ? ", waits for an order"
          : "";
    marks.push({ of: "removed", kind: but ? "gone" : "edit", says: `Removed${but}`, short: "Removed" });
  }
  const merged = deeds.merged.find(({ from }) => from === no);
  if (merged)
    marks.push({ of: "merged", kind: "edit", says: `Now one with ${name(merged.into)}`, short: "Merged" });
  for (const { monthly } of mine(deeds.ended))
    marks.push({ of: "ended", kind: "gone", says: `Ended ${dollars(monthly)} a month`, short: "Ended" });
  for (const { amount } of mine(deeds.forgiven))
    marks.push({
      of: "forgiven",
      kind: "gone",
      says: `Forgave ${dollars(amount)}`,
      short: `Lost ${dollars(amount)}`,
    });
  const back = mine(deeds.refunds);
  if (back.length) {
    const much = dollars(sum(back.map(({ amount }) => amount)));
    marks.push({ of: "refunds", kind: "held", says: `${much} back, held`, short: `${much} back` });
  }
  const mails = mine(deeds.mails);
  if (mails.length)
    marks.push({
      of: "mails",
      kind: "held",
      says: `${count(mails.length, "mail")} held`,
      short: count(mails.length, "mail"),
      more: mails.map(({ text }) => text).join("\n\n"),
    });
  const { fields = [] } = deeds.changed.find((one) => one.no === no) ?? {};
  if (fields.length)
    marks.push({
      of: "changed",
      kind: "edit",
      says: `New ${fields.map(({ field }) => field).join(", ")}`,
      short: `New ${fields[0]!.field}`,
      more: fields.map(({ from, to }) => `Was: ${from || "nothing"}\nNow: ${to || "nothing"}`).join("\n\n"),
    });
  return marks.map(({ of, ...mark }) =>
    extras.some(({ kind, who }) => kind === of && who.includes(no))
      ? { ...mark, kind: "gone", says: `${mark.says}, not asked for` }
      : mark,
  );
}

export function ago(at: number, now: number): string {
  const days = Math.floor((now - at) / 86_400_000);
  if (now - at < 60_000) return "Just now";
  if (now - at < 3_600_000) return `${count(Math.floor((now - at) / 60_000), "minute")} ago`;
  if (days < 1) return "Today";
  if (days < 60) return `${count(days, "day")} ago`;
  return days < 730 ? `${Math.floor(days / 30)} months ago` : `${Math.floor(days / 365)} years ago`;
}

/** "2026-12-26" as people say it. */
export const dayOf = (on: string) =>
  new Date(`${on}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
