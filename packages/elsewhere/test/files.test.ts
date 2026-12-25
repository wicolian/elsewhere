import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import type { Id } from "../example/convex/_generated/dataModel.js";
import { start } from "./setup.js";

let t: ReturnType<typeof start>;
let menu: Id<"menus">;
beforeEach(async () => {
  vi.useFakeTimers();
  t = start();
  menu = await t.mutation(api.menus.add, { zone: 1, text: "Soup" });
});

afterEach(() => void vi.useRealTimers());

const open = (from?: string) => t.mutation(api.worlds.open, { name: "plan", from });
const paint = (photo: string, world?: string) => t.action(api.menus.paint, { menu, photo, world });
const files = async () =>
  (await t.run((ctx) => ctx.db.system.query("_storage").collect())).map(({ _id }) => _id);
const photo = async (world?: string) => (await t.query(api.menus.ofZone, { zone: 1, world }))[0]!.photo;

test("a new photo in a world replaces the old one only when the world merges", async () => {
  const old = await paint("old");
  const world = await open();
  const file = await paint("new", world);
  const here = (file: Id<"_storage">, world?: string) => t.query(api.menus.hasPhoto, { file, world });
  const [yes, no] = [
    { url: true, row: true, listed: true },
    { url: false, row: false, listed: false },
  ];
  expect([await here(old), await here(old, world), await here(file, world)]).toEqual([yes, no, yes]);
  expect((await t.query(api.worlds.review, { world })).effects).toMatchObject([{ label: "Delete a file" }]);

  expect(await t.mutation(api.worlds.merge, { id: world })).toMatchObject({ ok: true, sent: 1 });
  expect(await files()).toEqual([file]);
  expect(await photo()).toBe(file);
});

test("what a discarded world stored is thrown away, also in worlds opened from it, and nothing else is", async () => {
  const old = await paint("old");
  const world = await open();
  await paint("new", world);
  await paint("newer", await open(world));
  const kept = await paint("kept", await open());
  await t.mutation(api.worlds.discard, { id: world });
  expect(await files()).toEqual([old, kept]);
});

test("the files of a world that ran out go when the next one opens", async () => {
  await paint("new", await open());
  for (let hours = 0; hours < 25; hours += 6) await t.settle();
  await open();
  expect(await files()).toEqual([]);
});

test("a file goes along when a world merges into the world it was opened from", async () => {
  const world = await open();
  const inner = await open(world);
  const file = await paint("new", inner);
  await t.mutation(api.worlds.merge, { id: inner });
  expect(await files()).toEqual([file]);
  await t.mutation(api.worlds.discard, { id: world });
  expect(await files()).toEqual([]);
});

test("discard during an upload leaves no file behind", async () => {
  const world = await open();
  const read = Blob.prototype.arrayBuffer;
  const upload = vi.spyOn(Blob.prototype, "arrayBuffer").mockImplementationOnce(async function (this: Blob) {
    await t.mutation(api.worlds.discard, { id: world });
    return read.call(this);
  });
  try {
    await expect(paint("late", world)).rejects.toThrow(/closed|cannot be used/i);
    expect(await files()).toEqual([]);
  } finally {
    upload.mockRestore();
  }
});
