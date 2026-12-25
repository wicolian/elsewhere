import type { GenericId } from "convex/values";
import { notHere } from "../errors.js";
import type { AnyCtx } from "./session.js";
import type { Env } from "./timeline.js";

type FileId = GenericId<"_storage">;

/**
 * `ctx.storage` in a world. A file that is stored is real from the start, because nobody sees it as long as no real row
 * speaks of it. It is kept if the world merges and thrown away if not. Deleting has no way back, so it waits.
 */
export function storageOf(raw: AnyCtx, { component }: Env, world: string): object {
  const { storage } = raw;
  const isDeleted = async (file: string) =>
    (await raw.runQuery(component.held.known, { world, ticket: file })).length > 0;
  const unlessDeleted =
    <T>(look: (file: FileId) => Promise<T | null>) =>
    async (file: FileId) =>
      (await isDeleted(file)) ? null : await look(file);

  // Which of these there are depends on the kind of function.
  return {
    ...("getUrl" in storage && { getUrl: unlessDeleted((file) => storage.getUrl(file)) }),
    ...("getMetadata" in storage && { getMetadata: unlessDeleted((file) => storage.getMetadata(file)) }),
    ...("get" in storage && { get: unlessDeleted((file) => storage.get(file)) }),
    ...("store" in storage && {
      store: async (...file: Parameters<typeof storage.store>) => {
        const id = await storage.store(...file);
        try {
          await raw.runMutation(component.files.stored, { world, file: id });
        } catch (error) {
          // The world may have closed during the upload.
          await storage.delete(id);
          throw error;
        }
        return id;
      },
    }),
    ...("delete" in storage && {
      delete: async (file: FileId) => {
        if ((await isDeleted(file)) || !(await storage.getUrl(file)))
          throw new Error(`There is no file ${file}.`);
        await raw.runMutation(component.held.end, { world, ticket: file, kind: "file" });
      },
    }),
    generateUploadUrl: () => {
      throw notHere(
        "Convex tells only the browser what it uploaded, so this world would not know its own file",
        "Upload in reality and give the world the id, or store the file with ctx.storage.store.",
      );
    },
  };
}

/** Delete it if it is still there. */
export async function deleteFile({ storage }: AnyCtx, file: string) {
  if (await storage.getUrl(file as FileId)) await storage.delete(file as FileId);
}

/** Files of worlds that nobody kept. The component cannot reach them, so they go when the app opens or closes a world. */
export async function dropFiles(raw: AnyCtx, { component }: Env) {
  if (!raw.storage || !("delete" in raw.storage)) return;
  const files = await raw.runQuery(component.files.unwanted, {});
  for (const file of files) await deleteFile(raw, file);
  await raw.runMutation(component.files.forget, { files });
}
