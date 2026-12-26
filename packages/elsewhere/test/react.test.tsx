// @vitest-environment happy-dom
import { ConvexProvider } from "convex/react";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, test } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { useConvex, usePaginatedQuery, useQuery, World, type Client } from "../src/react/index.js";
import { liveClient } from "./live-client.js";
import { start } from "./setup.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Every line any screen ever drew, so not even one frame can hide. */
let drawn: string[] = [];
beforeEach(() => void (drawn = []));
const line = (text: string) => (drawn.push(text), (<p>{text}</p>));

// Ordinary screens. They read the answer without asking if there is something wrong with it.
const Zone = () =>
  line(
    `zone ${
      useQuery(api.shop.zone, { zone: 1 })
        ?.map(({ name }) => name)
        .join() ?? "loading"
    }`,
  );
const Counted = () => line(`counted ${useQuery(api.shop.count, { zone: 1 })?.couriers ?? "loading"}`);
const Roster = () =>
  line(
    `roster ${usePaginatedQuery(api.shop.roster, {}, { initialNumItems: 5 })
      .results.map(({ name }) => name.toUpperCase())
      .join()}`,
  );

async function show(t: ReturnType<typeof start>, screen: ReactNode) {
  const { client, failures, update } = liveClient(t);
  const page = document.createElement("div");
  const rest = () => act(() => new Promise((done) => setTimeout(done, 20)));
  await act(() => createRoot(page).render(<ConvexProvider client={client}>{screen}</ConvexProvider>));
  await rest();
  const updated = async () => {
    await act(update);
    await rest();
  };
  return { page, failures, update: updated };
}

const screens = (id: string) => (
  <>
    <Zone />
    <World id={id} closed={<p>it is over</p>}>
      <Zone />
      <Counted />
      <Roster />
    </World>
  </>
);

test.each(["merge", "discard"] as const)("a screen that shows a world survives its %s", async (how) => {
  const t = start();
  await t.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Tea" });
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  await t.mutation(api.shop.hire, { name: "Ben", zone: 1, dish: "Tea", world });
  const { page, failures, update } = await show(t, screens(world));
  const before = ["zone Ana,Ben", "counted 2", "roster BEN,ANA"];
  expect(page.textContent).toBe(["zone Ana", ...before].join(""));

  await t.mutation(api.worlds[how], { id: world });
  drawn = [];
  await update();
  const reality = how === "merge" ? "zone Ana,Ben" : "zone Ana";
  expect(page.textContent).toBe(`${reality}it is over`);
  // On the way there, nobody saw a hole or a strange value.
  for (const text of drawn) expect([reality, ...before]).toContain(text);
  expect(failures).toEqual([]);
});

test("an old link to a world that is closed or was never there shows `closed` at once", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  await t.mutation(api.worlds.discard, { id: world });
  for (const id of [world, "nonsense"]) {
    const { page, failures } = await show(t, screens(id));
    expect(page.textContent).toBe("zone it is over");
    expect(failures).toEqual([]);
  }
});

test("asking for a closed world by its plain id is still an error", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  await t.mutation(api.worlds.discard, { id: world });
  await expect(t.query(api.shop.zone, { zone: 1, world })).rejects.toMatchObject({
    data: { code: "WORLD_CLOSED" },
  });
});

test("a list that grows above the pages already on the screen loses no row", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const hire = (name: string) => t.mutation(api.shop.hire, { name, zone: 1, dish: "Tea", world });
  for (const name of ["Ana", "Ben", "Cem"]) await hire(name);
  const Pages = () => {
    const { results, loadMore } = usePaginatedQuery(api.shop.roster, {}, { initialNumItems: 2 });
    return <button onClick={() => loadMore(2)}>{results.map(({ name }) => name).join()}</button>;
  };
  const { page, update } = await show(
    t,
    <World id={world}>
      <Pages />
    </World>,
  );
  expect(page.textContent).toBe("Cem,Ben");
  await act(() => page.querySelector("button")!.click());
  await update();
  expect(page.textContent).toBe("Cem,Ben,Ana");
  await hire("Dee");
  await update();
  expect(page.textContent).toBe("Dee,Cem,Ben,Ana");
});

test("a call by hand on the screen of a world stays in that world", async () => {
  const t = start();
  const world = await t.mutation(api.worlds.open, { name: "plan" });
  const hired = async () => (await here.query(api.shop.zone, { zone: 1 })).map(({ name }) => name);
  let here!: Client;
  const ByHand = () => ((here = useConvex()), null);
  await show(
    t,
    <World id={world}>
      <ByHand />
    </World>,
  );

  await here.mutation(api.shop.hire, { name: "Ana", zone: 1, dish: "Tea" });
  expect(await hired()).toEqual(["Ana"]);
  expect(await t.query(api.shop.zone, { zone: 1 })).toEqual([]);

  await t.mutation(api.worlds.discard, { id: world });
  const late = here.mutation(api.shop.hire, { name: "Ben", zone: 1, dish: "Tea" });
  await expect(late).rejects.toMatchObject({ data: { code: "WORLD_CLOSED" } });
  expect(await t.query(api.shop.zone, { zone: 1 })).toEqual([]);
});
