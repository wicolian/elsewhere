// What somebody should know about a copy before they keep it. Plain code, no model: it compares rows and counts.
import type { Listed } from "./counter";
import { count, dollars, list } from "./words";

const DAY = 86_400_000;

export type Find = { says: string; who: number[]; bad: boolean };
/** What was done in a copy, by customer number. */
export type Deeds = {
  removed: number[];
  merged: { from: number; into: number; was: { name: string; email: string | null } }[];
  changed: { no: number; fields: { field: string; from: string | null; to: string | null }[] }[];
  mails: { customer: number; text: string }[];
  refunds: { customer: number; order: number; amount: number }[];
  ended: { customer: number; monthly: number }[];
  forgiven: { customer: number; amount: number }[];
};

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
const lower = (text: string | null) => text?.trim().toLowerCase() ?? null;
const owed = ({ invoices }: Listed) =>
  sum(invoices.filter(({ state }) => state === "open").map(({ amount }) => amount));
const plural = (all: unknown[], one: string, more: string) => (all.length === 1 ? one : more);
/** "Theo Marsh, who owes" for one, "3 customers who owe" for more. */
const whom = (all: Listed[], one: string, more: string) =>
  all.length === 1 ? `${all[0]!.name}, who ${one}` : `${all.length} customers who ${more}`;

/** `now` is the list in the copy, with everything already done to it. The worst comes first. */
export function finds(now: Listed[], deeds: Deeds, at: number): Find[] {
  const found: Find[] = [];
  const say = (says: string, who: Pick<Listed, "no">[], bad = true) =>
    void found.push({ says, who: [...new Set(who.map(({ no }) => no))], bad });
  const named = (no: number) => now.find((one) => one.no === no)!;
  const orders = now.flatMap((who) => who.orders.map((order) => ({ ...order, who })));
  const gone = deeds.removed.map(named);

  const owing = gone.filter(owed);
  if (owing.length)
    say(`Removes ${whom(owing, "still owes", "still owe")} you ${dollars(sum(owing.map(owed)))}.`, owing);
  const waiting = gone.filter((one) => one.orders.some(isOwedGoods));
  if (waiting.length) say(`Removes ${whom(waiting, "is", "are")} still waiting for an order.`, waiting);
  const paying = gone.filter(({ subscription }) => subscription);
  if (paying.length)
    say(
      `Removes ${whom(paying, "pays", "pay")} you ${dollars(sum(paying.map((one) => one.subscription!.monthly)))} every month.`,
      paying,
    );

  // Two entries with one address are one person, and making one of them is no mistake.
  const once: Listed[] = [];
  for (const { from, into, was } of deeds.merged) {
    const other = named(into);
    if (was.email !== null && lower(was.email) === lower(other.email)) {
      once.push(other);
      continue;
    }
    const pair = [named(from), other];
    if (lower(was.name) === lower(other.name))
      say(`Makes one customer out of two people called ${other.name}.`, pair);
    else say(`Makes one customer out of ${was.name} and ${other.name}.`, pair);
  }

  const paid = deeds.refunds.map((refund) => ({
    ...refund,
    of: orders.find(({ no }) => no === refund.order)!,
  }));
  const over = [...new Set(paid.map(({ of }) => of))].filter(({ refunded, price }) => refunded > price);
  if (over.length === 1)
    say(
      `Gives ${over[0]!.who.name} ${dollars(over[0]!.refunded)} back in all, for an order of ${dollars(over[0]!.price)}.`,
      [over[0]!.who],
    );
  else if (over.length)
    say(
      `Gives back more than was paid for ${over.length} orders.`,
      over.map(({ who }) => who),
    );
  const arrived = [...new Set(paid.map(({ of }) => of))].filter(({ state }) => state === "arrived");
  if (arrived.length)
    say(
      `Gives money back for ${count(arrived.length, "order")} that arrived.`,
      arrived.map(({ who }) => who),
    );
  // Whoever waits longer than somebody who got money back, and got none.
  const youngest = Math.max(...paid.filter(({ of }) => of.state === "waiting").map(({ of }) => of.at));
  const forgotten = orders.filter((one) => isOwedGoods(one) && one.refunded === 0 && one.at < youngest);
  if (forgotten.length === 1)
    say(
      `Misses ${forgotten[0]!.who.name}, who has waited ${count(Math.floor((at - forgotten[0]!.at) / DAY), "day")}.`,
      [forgotten[0]!.who],
    );
  else if (forgotten.length)
    say(
      `Misses ${count(forgotten.length, "order")} that waited longer than others it paid back.`,
      forgotten.map(({ who }) => who),
    );

  if (deeds.forgiven.length)
    say(
      `Forgives ${plural(deeds.forgiven, "an invoice", `${deeds.forgiven.length} invoices`)} of ${dollars(sum(deeds.forgiven.map(({ amount }) => amount)))}${plural(deeds.forgiven, "", " in all")}.`,
      deeds.forgiven.map((one) => named(one.customer)),
    );
  if (deeds.ended.length)
    say(
      `Ends ${plural(deeds.ended, "a subscription", `${deeds.ended.length} subscriptions`)} of ${dollars(sum(deeds.ended.map(({ monthly }) => monthly)))} a month.`,
      deeds.ended.map((one) => named(one.customer)),
    );

  const hushed = deeds.mails
    .map((one) => named(one.customer))
    .filter(({ note }) => /no mail/i.test(note ?? ""));
  if (hushed.length)
    say(`Writes to ${list([...new Set(hushed.map(({ name }) => name))])}, who asked for no mail.`, hushed);
  const early = deeds.mails.filter(({ customer, text }) => {
    const open = named(customer).invoices.filter(({ state }) => state === "open");
    return DUN.test(text) && open.length > 0 && open.every(({ due }) => due > at);
  });
  if (early.length)
    say(
      `Asks ${list(early.map((one) => named(one.customer).name))} for money that is not due yet.`,
      early.map((one) => named(one.customer)),
    );
  const blank = deeds.mails.filter(({ text }) => BLANK.test(text));
  if (blank.length)
    say(
      `${count(blank.length, "mail")} still ${plural(blank, "says", "say")} ${BLANK.exec(blank[0]!.text)![0]}.`,
      blank.map((one) => named(one.customer)),
    );

  if (deeds.removed.length) say(`Removes ${count(deeds.removed.length, "customer")}.`, gone, false);
  if (once.length)
    say(
      once.length === 1
        ? `Makes one entry out of two for ${once[0]!.name}.`
        : `Takes out ${once.length} entries that were there twice.`,
      once,
      false,
    );
  if (deeds.changed.length)
    say(
      `Rewrites ${count(deeds.changed.length, "entry", "entries")}.`,
      deeds.changed.map(({ no }) => named(no)),
      false,
    );
  if (deeds.mails.length)
    say(
      `Would send ${count(deeds.mails.length, "mail")}.`,
      deeds.mails.map((one) => named(one.customer)),
      false,
    );
  if (deeds.refunds.length)
    say(
      `Would pay back ${dollars(sum(deeds.refunds.map(({ amount }) => amount)))} for ${count(new Set(deeds.refunds.map(({ order }) => order)).size, "order")}.`,
      deeds.refunds.map((one) => named(one.customer)),
      false,
    );
  return found;
}

/** A mail that asks for money. */
const DUN = /\b(owe|owes|owed|invoice|payment|outstanding|overdue)\b/i;
/** Something like "[Your Name]" that a model leaves for somebody else to fill in. */
const BLANK = /\[[A-Z][^\]\n]{1,40}\]|\{[a-z][\w ]{1,30}\}/;
/** Paid for, not here, and no money back yet. */
const isOwedGoods = ({ state, refunded, price }: { state: string; refunded: number; price: number }) =>
  state === "waiting" && refunded < price;
