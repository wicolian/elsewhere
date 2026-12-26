// Part of what was done in a copy goes back to how it is in the shop, so that the rest can be kept without it.
import { v } from "convex/values";
import { internalMutation, worlds } from "../elsewhere";
import { refuse } from "../access";
import { all, CLOSED, enter, visitor } from "./door";

const kind = v.union(
  ...(["removed", "merged", "changed", "mails", "refunds", "ended", "forgiven"] as const).map((one) =>
    v.literal(one),
  ),
);
export const leaving = v.array(v.object({ kind, who: v.array(v.number()) }));

const TOLD = ["name", "email", "town", "note"] as const;

/** Rows get back what they had before the copy, and what waited to go out never does. */
export const out = internalMutation({
  args: { ...visitor, what: leaving },
  returns: v.null(),
  handler: async (ctx, { visitor, what }) => {
    if (!ctx.world) refuse(CLOSED);
    const shop = await enter(ctx, visitor);
    const { changes } = await worlds.diff(ctx);
    // Everything is looked up as the agent left it, because taking a merge apart changes whose orders are whose.
    const isOut = (one: (typeof what)[number]["kind"], no: number) =>
      what.some(({ kind, who }) => kind === one && who.includes(no));
    const orders = await all(ctx, "shopOrders", shop._id);
    for (const change of changes) {
      if (change.table === "shopCustomers") {
        const { fields, doc } = change;
        if (isOut(doc.into === null ? "removed" : "merged", doc.no) && fields.removed)
          await ctx.db.patch("shopCustomers", change.id, {
            removed: fields.removed.from,
            into: fields.into?.from ?? null,
          });
        if (isOut("changed", doc.no))
          await ctx.db.patch(
            "shopCustomers",
            change.id,
            Object.fromEntries(TOLD.flatMap((field) => (fields[field] ? [[field, fields[field].from]] : []))),
          );
      } else if (change.table === "shopMails") {
        if (change.doc.state === "held" && isOut("mails", change.doc.customer))
          await ctx.db.delete("shopMails", change.id);
      } else if (change.table === "shopRefunds") {
        if (change.doc.state !== "held" || !isOut("refunds", change.doc.customer)) continue;
        const order = orders.find(({ no }) => no === change.doc.order)!;
        order.refunded -= change.doc.amount;
        await ctx.db.patch("shopOrders", order._id, { refunded: order.refunded });
        await ctx.db.delete("shopRefunds", change.id);
      } else if (change.table === "shopInvoices") {
        if (change.fields.state && isOut("forgiven", change.doc.customer))
          await ctx.db.patch("shopInvoices", change.id, { state: "open" });
      } else if (change.table === "shopSubscriptions") {
        if (change.fields.ended && isOut("ended", change.doc.customer))
          await ctx.db.patch("shopSubscriptions", change.id, { ended: null });
      }
      if (
        change.table === "shopOrders" ||
        change.table === "shopInvoices" ||
        change.table === "shopSubscriptions"
      ) {
        const customer = change.fields.customer?.from;
        if (typeof customer === "number" && isOut("merged", customer))
          await ctx.db.patch(change.table, change.id, { customer });
      }
    }
    return null;
  },
});
