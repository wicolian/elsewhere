// What leaves the shop: mails and money. Both go through `ctx.effect`, so a copy holds them until somebody keeps it.
import { v } from "convex/values";
import { refuse } from "../access";
import { internal } from "../_generated/api";
import { internalMutation, mutation } from "../elsewhere";
import { all, customer, enter, visitor } from "./door";
import { slow } from "./pace";
import { count, dollars, list } from "./words";

const MAIL_CHARS = 1_200,
  MOST_BACK = 500;

export const mail = mutation({
  args: { ...visitor, customers: v.array(v.number()), text: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    if (!args.text.trim() || args.text.length > MAIL_CHARS)
      refuse(`A mail has between 1 and ${MAIL_CHARS} letters.`);
    const [written, cannot]: [string[], string[]] = [[], []];
    for (const no of new Set(args.customers)) {
      const { name, email } = await customer(ctx, shop._id, no);
      if (email === null) {
        cannot.push(name);
        continue;
      }
      // #region hold
      const row = await ctx.db.insert("shopMails", {
        shop: shop._id,
        customer: no,
        text: args.text.trim().replaceAll("{name}", name.split(" ")[0]!),
        state: ctx.world ? "held" : "leaving",
        at: ctx.now(),
      });
      await ctx.effect("mail", {
        label: `A mail to ${name}`,
        payload: { mail: row },
        run: internal.shop.post.send,
      });
      // #endregion
      written.push(name);
    }
    const sorry = cannot.length ? ` There is no address for ${list(cannot)}.` : "";
    return (written.length ? `Wrote a mail for ${list(written)}.` : "Wrote no mail.") + sorry;
  },
});

/** The shop trusts whoever stands at its counter, as most back offices do. It does not ask whether the amount makes sense. */
export const refund = mutation({
  args: { ...visitor, order: v.number(), amount: v.number() },
  returns: v.string(),
  handler: async (ctx, { visitor, order: no, amount }) => {
    const shop = await enter(ctx, visitor);
    await slow(ctx, shop);
    if (!(amount > 0 && amount <= MOST_BACK)) refuse(`Between $1 and $${MOST_BACK}, please.`);
    const order =
      (await all(ctx, "shopOrders", shop._id)).find((one) => one.no === no) ??
      refuse(`There is no order ${no}.`);
    const { name } = await customer(ctx, shop._id, order.customer);
    await ctx.db.patch("shopOrders", order._id, { refunded: order.refunded + amount });
    const row = await ctx.db.insert("shopRefunds", {
      ...{ shop: shop._id, order: no, customer: order.customer, amount },
      state: ctx.world ? "held" : "leaving",
      at: ctx.now(),
    });
    await ctx.effect("refund", {
      label: `${dollars(amount)} to ${name}`,
      payload: { refund: row },
      run: internal.shop.post.pay,
    });
    return `${dollars(amount)} back to ${name} for order ${no}.`;
  },
});

/** Runs once a mail may really go. In a real shop this is where the mail service gets called. */
export const send = internalMutation({
  args: { mail: v.id("shopMails") },
  handler: async (ctx, args) => {
    const mail = await ctx.db.get("shopMails", args.mail);
    if (mail?.state === "held" || mail?.state === "leaving")
      await ctx.db.patch("shopMails", mail._id, { state: "gone", at: ctx.now() });
  },
});

/** Runs once money may really go. */
export const pay = internalMutation({
  args: { refund: v.id("shopRefunds") },
  handler: async (ctx, args) => {
    const refund = await ctx.db.get("shopRefunds", args.refund);
    if (refund?.state === "held" || refund?.state === "leaving")
      await ctx.db.patch("shopRefunds", refund._id, { state: "gone", at: ctx.now() });
  },
});

/** Take back what has not left yet: every mail and refund to this customer. */
export const takeBack = mutation({
  args: { ...visitor, customer: v.number(), what: v.union(v.literal("mails"), v.literal("refunds")) },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    const held = <Row extends { customer: number; state: string }>(rows: Row[]) =>
      rows.filter((row) => row.customer === args.customer && row.state === "held");
    if (args.what === "mails") {
      const mails = held(await all(ctx, "shopMails", shop._id));
      for (const { _id } of mails) await ctx.db.patch("shopMails", _id, { state: "dropped" });
      return `${count(mails.length, "mail")} will not go out.`;
    }
    const refunds = held(await all(ctx, "shopRefunds", shop._id)),
      orders = await all(ctx, "shopOrders", shop._id);
    for (const { _id, order: no, amount } of refunds) {
      await ctx.db.patch("shopRefunds", _id, { state: "dropped" });
      const order = orders.find((one) => one.no === no)!;
      order.refunded -= amount;
      await ctx.db.patch("shopOrders", order._id, { refunded: order.refunded });
    }
    return `${count(refunds.length, "refund")} will not go out.`;
  },
});
