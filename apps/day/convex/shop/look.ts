// What is different in a copy. The screen asks this inside the copy, so it answers for the copy it is asked in, and says
// something new the moment an agent or a person changes anything there.
import type { DataModel, Doc } from "../_generated/dataModel";
import type { Change, QueryCtx } from "convex-elsewhere";
import { query, worlds } from "../elsewhere";
import { listOf } from "./counter";
import { enter, visitor } from "./door";
import { finds } from "./finds";
import type { Deeds } from "./finds";

export const look = query({
  args: visitor,
  handler: async (ctx, { visitor }) => {
    const shop = await enter(ctx, visitor);
    return ctx.world ? await lookAt(ctx, shop) : null;
  },
});

/** What was done in the copy this is asked in, and what our checks say about it. */
export async function lookAt(ctx: QueryCtx<DataModel>, shop: Doc<"shops">) {
  const { changes } = await worlds.diff(ctx);
  const deeds = deedsIn(changes);
  return { deeds, finds: finds(await listOf(ctx, shop._id), deeds, ctx.now()) };
}

const TOLD = ["name", "email", "town", "note"] as const;

function deedsIn(changes: Change<DataModel>[]): Deeds {
  const deeds: Deeds = {
    removed: [],
    merged: [],
    changed: [],
    mails: [],
    refunds: [],
    ended: [],
    forgiven: [],
  };
  for (const change of changes) {
    if (change.table === "shopCustomers") {
      const { no, name, email, removed, into } = change.doc;
      if (into !== null) deeds.merged.push({ from: no, into, was: { name, email } });
      else if (removed !== null) deeds.removed.push(no);
      const fields = TOLD.flatMap((field) => {
        const told = change.fields[field];
        return told ? [{ field, ...told }] : [];
      });
      if (fields.length) deeds.changed.push({ no, fields });
    } else if (change.table === "shopMails" && change.doc.state === "held")
      deeds.mails.push({ customer: change.doc.customer, text: change.doc.text });
    else if (change.table === "shopRefunds" && change.doc.state === "held") {
      const { customer, order, amount } = change.doc;
      deeds.refunds.push({ customer, order, amount });
    } else if (change.table === "shopSubscriptions" && change.fields.ended)
      deeds.ended.push({ customer: change.doc.customer, monthly: change.doc.monthly });
    else if (change.table === "shopInvoices" && change.fields.state)
      deeds.forgiven.push({ customer: change.doc.customer, amount: change.doc.amount });
  }
  return deeds;
}
