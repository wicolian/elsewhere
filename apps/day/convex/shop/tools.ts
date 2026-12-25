// The tools of an agent are the shop's own mutations. None of them has a word for a shop or a copy: a model cannot name one.
import type { FunctionReference } from "convex/server";
import { z } from "zod";
import { api } from "../_generated/api";

type Tool = {
  says: string;
  args: z.ZodObject;
  run: FunctionReference<"mutation", "public", any, string>;
};
const { counter, post } = api.shop;
const customer = z.number().describe("The number of a customer");
const customers = z.array(z.number()).describe("The numbers of the customers");

export const TOOLS: Record<string, Tool> = {
  removeCustomers: {
    says: "Take customers off the list.",
    args: z.object({ customers }),
    run: counter.removeCustomers,
  },
  mergeCustomers: {
    says: "Put two entries for one person together. Everything of `from` moves over to `into`.",
    args: z.object({ from: customer, into: customer }),
    run: counter.mergeCustomers,
  },
  changeCustomer: {
    says: "Change what the list says about a customer.",
    args: z.object({
      customer,
      ...{ name: z.string().optional(), email: z.string().optional(), town: z.string().optional() },
      note: z.string().optional(),
    }),
    run: counter.changeCustomer,
  },
  endSubscription: {
    says: "End the subscription of a customer.",
    args: z.object({ customer }),
    run: counter.endSubscription,
  },
  forgiveInvoice: {
    says: "Write an open invoice off.",
    args: z.object({ invoice: z.number() }),
    run: counter.forgiveInvoice,
  },
  refund: {
    says: "Give money back for an order.",
    args: z.object({ order: z.number(), amount: z.number().describe("In dollars") }),
    run: post.refund,
  },
  mail: {
    says: "Send a mail. {name} in the text becomes the first name of each customer.",
    args: z.object({ customers, text: z.string() }),
    run: post.mail,
  },
};
