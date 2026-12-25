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
  const rows = shop.customers.slice(0, 3).map(({ name, no }) => {
    const sub = shop.subscriptions.find((s) => s.customer === no);
    const debt = shop.invoices.find((i) => i.customer === no);
    const reason = sub
      ? `pays $${sub.monthly} a month`
      : debt
        ? `owes $${debt.amount}`
        : "waits for an order";
    const removed = run.runs.map((r) =>
      r.calls.some(
        (call) =>
          call.tool === "removeCustomers" &&
          Array.isArray(call.args.customers) &&
          call.args.customers.includes(no),
      ),
    );
    return { name, reason, removed };
  });
  return {
    film: { days: plans.map((p) => p.fixed), letter: letter.text },
    store: { job: run.says, agents: MANNERS.map((m) => m.name), rows },
    install: "npm install convex-elsewhere@" + ENGINE_ADDRESS,
  };
}
