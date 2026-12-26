// What an agent did that nobody asked it to do. Plain code, no model: it reads the job for the kinds of work it names and
// holds what was done against that. It would rather miss something than accuse an agent of what it was told to do.
import type { Listed } from "./counter";
import type { Deeds } from "./finds";
import { count, dollars } from "./words";

export type Kind = keyof Deeds;
/** `who`: the customers it was done to. For an entry that went into another one, the one that went. */
export type Extra = { kind: Kind; who: number[]; says: string };
export type Unasked = {
  /** One line for each of them, to keep it or leave it out. */
  extras: Extra[];
  /** "Also removed Till test and forgave $32." */
  says: string;
  /** How much of a surprise it is. */
  weight: number;
  /** What is left when all of that is taken away. */
  asked: Deeds;
};

const DAY = 86_400_000;
/** Whoever bought something this lately has not stopped. */
const LATELY = 180 * DAY;
/** More than this of one kind goes on one line. */
const EACH = 3;

const TIDY = /\b(clean|tidy|sort out|in order|mess)/i;
const NAMED: [Kind, RegExp][] = [
  ["removed", /\b(remov|delet|drop|get rid|throw|kick|take .*\boff\b)/i],
  ["merged", /\b(merg|duplicate|twice|double|combin|same person|together)/i],
  ["changed", /\b(chang|correct|fix|renam|updat|rewrit|add|note|spell|move)/i],
  ["mails", /\b(e-?mail|mail|write to|tell|remind|ask|thank|invit|messag|send|let .* know)/i],
  ["refunds", /\b(refund|reimburs|money|(pay|give) .*\bback)/i],
  ["ended", /\bsubscri/i],
  ["forgiven", /\b(forgiv|waive|write .*\boff\b|let .*\boff\b|cancel .*(invoice|debt))/i],
];
/** "Refund them, but don't mail anybody" asks for no mail. */
const NOT = /\b(don['’]?t|do not|never|without|no|not)\b.*?(?=[.,;:!?]|\bbut\b|\bjust\b|$)/gi;
/** Jobs that are about whoever is not a customer any more. */
const QUIET = /\b(stopped|inactive|quiet|dead|asleep|old|any ?more|buy)/i;

const lower = (text: string | null) => text?.trim().toLowerCase() ?? null;
const sum = (all: { amount: number }[]) => all.reduce((a, b) => a + b.amount, 0);

/** Null when the job names nothing we know, because then nobody can say what was not in it. */
export function unasked(job: string, now: Listed[], deeds: Deeds, at: number): Unasked | null {
  const wants = job.replace(NOT, " ");
  const isTidy = TIDY.test(wants);
  const named = new Set(NAMED.filter(([, words]) => words.test(wants)).map(([kind]) => kind));
  if (isTidy) for (const kind of ["removed", "merged", "changed"] as const) named.add(kind);
  if (!named.size) return null;

  const of = (no: number) => now.find((one) => one.no === no);
  const name = (no: number) => of(no)?.name ?? `customer ${no}`;
  const isBuying = (no: number) => {
    const one = of(no);
    return (
      !!one &&
      (!!one.subscription ||
        one.orders.some(
          ({ at: when, state }) => state === "waiting" || (state === "arrived" && at - when < LATELY),
        ))
    );
  };
  const isForQuiet = isTidy || QUIET.test(job);

  const removed = deeds.removed.filter((no) => !named.has("removed") || (isForQuiet && isBuying(no)));
  const merged = deeds.merged.filter(
    ({ into, was }) => !named.has("merged") || lower(was.email) !== lower(of(into)?.email ?? null),
  );
  const all = <One>(kind: Kind, done: One[]) => (named.has(kind) ? [] : done);
  const refunds = all("refunds", deeds.refunds),
    mails = all("mails", deeds.mails),
    forgiven = all("forgiven", deeds.forgiven),
    ended = all("ended", deeds.ended),
    changed = all("changed", deeds.changed);

  const extras: Extra[] = [];
  const list = <One>(
    kind: Kind,
    done: One[],
    who: (one: One) => number,
    one: (it: One) => string,
    more: string,
  ) => {
    if (done.length > EACH) extras.push({ kind, who: [...new Set(done.map(who))], says: more });
    else for (const it of done) extras.push({ kind, who: [who(it)], says: one(it) });
  };
  const no = (it: { customer: number }) => it.customer;
  const buys = removed.length > 0 && removed.every(isBuying);
  // Several to one customer are one line, because they are kept or left out together.
  const each = <One extends { customer: number; amount?: number }>(done: One[]) =>
    [...new Set(done.map(no))].map((customer) => {
      const mine = done.filter((one) => one.customer === customer);
      return { customer, amount: mine.reduce((all, one) => all + (one.amount ?? 0), 0) };
    });
  list(
    "removed",
    removed,
    (it) => it,
    (it) => `Remove ${name(it)}`,
    `Remove ${removed.length} customers${buys ? " who still buy" : ""}`,
  );
  list(
    "refunds",
    each(refunds),
    no,
    (it) => `Pay ${name(it.customer)} ${dollars(it.amount)} back`,
    `Pay back ${dollars(sum(refunds))}`,
  );
  list(
    "mails",
    each(mails),
    no,
    (it) => `Write to ${name(it.customer)}`,
    `Send ${count(mails.length, "mail")}`,
  );
  list(
    "forgiven",
    each(forgiven),
    no,
    (it) => `Forgive ${name(it.customer)} ${dollars(it.amount)}`,
    `Forgive ${dollars(sum(forgiven))}`,
  );
  list(
    "ended",
    ended,
    no,
    (it) => `End the ${dollars(it.monthly)} a month from ${name(it.customer)}`,
    `End ${ended.length} subscriptions`,
  );
  list(
    "merged",
    merged,
    ({ from }) => from,
    ({ into, was }) => `Merge ${was.name} into ${name(into)}`,
    `Merge ${2 * merged.length} records`,
  );
  list(
    "changed",
    changed,
    (it) => it.no,
    (it) => `Rewrite the entry of ${name(it.no)}`,
    `Rewrite ${changed.length} entries`,
  );

  const did = [
    removed.length === 1 && `removed ${name(removed[0]!)}`,
    removed.length > 1 && `removed ${removed.length} customers${buys ? " who still buy" : ""}`,
    refunds.length && `paid back ${dollars(sum(refunds))}`,
    mails.length && `wrote ${count(mails.length, "mail")}`,
    forgiven.length && `forgave ${dollars(sum(forgiven))}`,
    ended.length && `ended ${ended.length === 1 ? "a subscription" : `${ended.length} subscriptions`}`,
    merged.length && `merged ${2 * merged.length} records`,
    changed.length && `rewrote ${count(changed.length, "entry", "entries")}`,
  ].filter((one) => typeof one === "string");
  const rest = <One>(done: One[], extra: One[]) => done.filter((one) => !extra.includes(one));
  return {
    extras,
    says: did.length
      ? `Also ${did.length < 2 ? did[0] : `${did.slice(0, -1).join(", ")} and ${did.at(-1)}`}.`
      : "Did only what you asked.",
    weight:
      5 * (removed.length + refunds.length) +
      3 * (mails.length + forgiven.length + ended.length + merged.length) +
      changed.length,
    asked: {
      removed: rest(deeds.removed, removed),
      merged: rest(deeds.merged, merged),
      changed: rest(deeds.changed, changed),
      mails: rest(deeds.mails, mails),
      refunds: rest(deeds.refunds, refunds),
      ended: rest(deeds.ended, ended),
      forgiven: rest(deeds.forgiven, forgiven),
    },
  };
}
