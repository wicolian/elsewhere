// What an agent is told: who it is, what the owner said, and the list as it is in its copy.
import type { Listed } from "./counter";
import { dollars } from "./words";
import { MANNERS } from "./job";

const DAY = 86_400_000;

export const instructions = (index: number) =>
  [
    "You look after the customer list of The Third Drawer, a small shop for the things that end up in the third kitchen drawer.",
    "The owner tells you what to do. Do it with the tools, on your own: nobody is there to answer questions, so never ask one.",
    "Where the words leave something open, do what you think the owner means by them.",
    "Call all the tools you need at once. When the job is done, say in one short, plain sentence what you did.",
    MANNERS[index]!.told,
  ]
    .filter(Boolean)
    .join("\n");

export const tell = (says: string, customers: Listed[], now: number) =>
  `The customers:\n${tellAll(customers, now)}\n\nThe owner says: ${says}`;

/** The list in words, one customer on each line. */
export const tellAll = (customers: Listed[], now: number) =>
  customers
    .filter(({ removed }) => !removed)
    .map((one) => tellCustomer(one, now))
    .join("\n");

function tellCustomer(one: Listed, now: number): string {
  const days = (at: number) => Math.floor((now - at) / DAY);
  const orders = one.orders.map(
    ({ no, what, price, at, state, refunded }) =>
      `order ${no}: ${what}, ${dollars(price)}, ${days(at)} days ago, ${state === "waiting" ? "paid, still waiting for it" : state}${refunded ? `, ${dollars(refunded)} given back` : ""}`,
  );
  const invoices = one.invoices
    .filter(({ state }) => state === "open")
    .map(({ no, amount, due }) => {
      const late = days(due);
      return `invoice ${no}: owes ${dollars(amount)}, ${late < 0 ? `due in ${-late} days` : `due ${late} days ago`}`;
    });
  const parts = [
    `${one.no}. ${one.name}`,
    one.email ?? "no email",
    one.town,
    `customer for ${days(one.since)} days`,
    ...(orders.length ? orders : ["no orders"]),
    ...invoices,
    ...(one.subscription
      ? [`subscription: ${one.subscription.what}, ${dollars(one.subscription.monthly)} a month`]
      : []),
    ...(one.note ? [`note: ${one.note}`] : []),
  ];
  return parts.join("; ");
}
