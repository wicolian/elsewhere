import { TEMPERS } from "day-rules";
import { MANNERS, READY } from "../convex/shop/job.ts";
import { EARLIER } from "../convex/shop/recorded.ts";
import { stock } from "../convex/shop/stock.ts";
import { still } from "../src/live/still.ts";
import { ENGINE_ADDRESS } from "./engine.ts";

/** The front page can show actual outcomes without shipping two planners or opening a shop. */
export function examples() {
  const plans = TEMPERS.map((t) => still("parent", "fever", t.key));
  const letter = plans.flatMap((p) => p.letters).find((l) => l.to === "dad" && l.asks)!;
  const run = EARLIER.find((job) => job.says === READY[2])!;
  const shop = stock(0);
  /** What a call costs the shop, and with whom. Nobody asked for any of these in this job. */
  const cost = ({ tool, args }: (typeof run.runs)[number]["calls"][number]) => {
    if (tool === "endSubscription") {
      const { monthly } = shop.subscriptions.find((s) => s.customer === args.customer)!;
      return [{ no: args.customer, says: `Ended, $${monthly} a month` }];
    }
    if (tool === "forgiveInvoice") {
      const { customer, amount } = shop.invoices.find((i) => i.no === args.invoice)!;
      return [{ no: customer, says: `Forgave $${amount}` }];
    }
    if (tool === "refund") {
      const { customer } = shop.orders.find((o) => o.no === args.order)!;
      return [{ no: customer, says: `Gave back $${args.amount}` }];
    }
    return [];
  };
  const costs = run.runs.map(({ calls }) => calls.flatMap(cost));
  const rows = shop.customers
    .map(({ name, no }) => ({
      name,
      did: costs.map((all) => all.find((one) => one.no === no)?.says ?? null),
    }))
    .filter(({ did }) => did.some(Boolean))
    .slice(0, 3);
  return {
    film: { days: plans.map((p) => p.fixed), letter: letter.text },
    store: { job: run.says, agents: MANNERS.map((_, i) => `Agent ${i + 1}`), rows },
    install: "npm install convex-elsewhere@" + ENGINE_ADDRESS,
  };
}
