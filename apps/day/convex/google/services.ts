// What an account has connected through Composio: its calendar, and its mail. Connecting, coming back from Google, letting go.
// elsewhere-ignore-file: what somebody has connected is no part of a day
import { v } from "convex/values";
import { accountOf, newToken, refuse } from "../access";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { env, internalAction, internalMutation, internalQuery } from "../_generated/server";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";
import { isOn, newLink, remove, stateOf } from "./composio";
import type { Link, What } from "./composio";
import { isFollowing, startFollowing, stopFollowing } from "./following";
import { atMost } from "../limits";
import { report } from "../report";

const MINUTE = 60_000;
export const what = v.union(v.literal("calendar"), v.literal("mail"));
export const link = v.object({ id: v.string(), user: v.string() });
/** Somebody who has not come back from Google by now is not coming. */
const PATIENCE_MS = 30 * MINUTE;
/** How long we wait for a connection to come to life once somebody is back, and how often we try to delete one. */
const LOOKS = 10,
  LOOK_MS = 1_000,
  CUTS = 8;

export const signedIn = async (ctx: Pick<QueryCtx, "auth">) =>
  (await accountOf(ctx)) ?? refuse("Sign in first.");
export const serviceOf = (ctx: Pick<QueryCtx, "db">, account: string) =>
  ctx.db
    .query("services")
    .withIndex("by_account", (q) => q.eq("account", account))
    .unique();
/** The connection, if it can be used. */
export const linkOf = (service: Doc<"services"> | null, which: What): Link | null => {
  const one = service?.[which];
  return one?.state === "connected" ? { id: one.id, user: service!.user } : null;
};
export const countCall = async (ctx: MutationCtx, account: string) => {
  await atMost(ctx, "calendarPerAccount", account, "That is a lot of asking for one hour.");
  await atMost(ctx, "calendarPerDay", undefined, "We have asked Google all we can today.");
};

/** Where this site lives. The first one is where links in mails point to. */
export const origins = () =>
  (env.APP_ORIGIN ?? "http://localhost:5273")
    .split(",")
    .map((one) => one.trim().replace(/\/+$/, ""))
    .filter(Boolean);

/** Google sends somebody here afterwards, so it can only be a page of ours. */
function wayBack(back: string): URL {
  let url: URL;
  try {
    url = new URL(back);
  } catch {
    return refuse("That is not a page to come back to.");
  }
  if (!origins().includes(url.origin) || url.username || url.password)
    refuse("You can only come back to a page of this site.");
  return url;
}

export async function connect(ctx: ActionCtx, which: What, back: string): Promise<string> {
  const url = wayBack(back);
  if (!isOn(which)) refuse(`Connecting your ${which} is not set up here.`);
  const user: string = await ctx.runMutation(internal.google.services.begin, { what: which });
  const proof = newToken();
  url.searchParams.set("arrived", proof);
  const made = await newLink(which, user, url.href);
  if (!made) return refuse("Google can't be reached right now. Try again in a minute.");
  await ctx.runMutation(internal.google.services.started, { what: which, id: made.id, proof });
  return made.url;
}

export const begin = internalMutation({
  args: { what },
  returns: v.string(),
  handler: async (ctx, { what: which }) => {
    const account = await signedIn(ctx);
    await countCall(ctx, account);
    const service = await serviceOf(ctx, account);
    if (service?.[which]?.state === "connected") refuse(`Your ${which} is connected already.`);
    if (service) return service.user;
    const user = newToken();
    await ctx.db.insert("services", { account, user, calendar: null, mail: null, writing: null });
    return user;
  },
});

export const started = internalMutation({
  args: { what, id: v.string(), proof: v.string() },
  handler: async (ctx, { what: which, id, proof }) => {
    const service = await serviceOf(ctx, await signedIn(ctx));
    // The account was closed in the meantime, or another window was faster.
    if (!service || service[which]?.state === "connected")
      return void (await ctx.scheduler.runAfter(0, internal.google.services.cut, {
        id,
        revoke: false,
        tries: 0,
      }));
    if (service[which])
      await ctx.scheduler.runAfter(0, internal.google.services.cut, {
        id: service[which].id,
        revoke: false,
        tries: 0,
      });
    await ctx.db.patch("services", service._id, { [which]: { id, state: "waiting", proof } });
    await ctx.scheduler.runAfter(PATIENCE_MS, internal.google.services.tooLate, {
      service: service._id,
      what: which,
      id,
    });
  },
});

export const tooLate = internalMutation({
  args: { service: v.id("services"), what, id: v.string() },
  handler: async (ctx, { service: row, what: which, id }) => {
    const service = await ctx.db.get("services", row),
      one = service?.[which];
    if (service && one?.id === id && one.state === "waiting") await letGo(ctx, service, which);
  },
});

/** The one attempt this proof belongs to, if the person who is signed in began it. */
export const attempt = internalQuery({
  args: { proof: v.string() },
  handler: async (ctx, { proof }): Promise<{ what: What; link: Link; isOpen: boolean } | null> => {
    const service = await serviceOf(ctx, await signedIn(ctx));
    const which = (["calendar", "mail"] as const).find((one) => service?.[one]?.proof === proof);
    return service && which
      ? {
          what: which,
          link: { id: service[which]!.id, user: service.user },
          isOpen: service[which]!.state === "connected",
        }
      : null;
  },
});

/**
 * Somebody is back from Google. The address they came back on has a proof in it that only the person at Google's page was
 * given. So a link that is passed on connects nothing: whoever follows it is not signed in as the one who made it.
 */
export async function arrived(ctx: ActionCtx, proof: string): Promise<What> {
  const found = await ctx.runQuery(internal.google.services.attempt, { proof });
  if (!found) return refuse("This was not started here. Connect it once more.");
  if (found.isOpen) return found.what;
  for (let look = 0; look < LOOKS; look++) {
    const state = await stateOf(found.link);
    if (state === "open" || state === "shut") {
      const isKept: boolean = await ctx.runMutation(internal.google.services.settled, {
        proof,
        isOpen: state === "open",
      });
      return state === "open" && isKept
        ? found.what
        : refuse("Google did not let us in. Nothing is connected. You can try again.");
    }
    await new Promise((done) => setTimeout(done, LOOK_MS));
  }
  return refuse("Google has not finished yet. Try again in a minute.");
}

export const settled = internalMutation({
  args: { proof: v.string(), isOpen: v.boolean() },
  returns: v.boolean(),
  handler: async (ctx, { proof, isOpen }) => {
    const service = await serviceOf(ctx, await signedIn(ctx));
    const which = (["calendar", "mail"] as const).find((one) => service?.[one]?.proof === proof);
    if (!service || !which) return false;
    if (isOpen) {
      await ctx.db.patch("services", service._id, { [which]: { ...service[which]!, state: "connected" } });
      if (which === "calendar" && isFollowing()) await startFollowing(ctx, service.account);
    } else await letGo(ctx, service, which);
    return true;
  },
});

/** Let go of one. It cannot be used from this moment on, and it is deleted at Composio right after. */
export async function letGo(ctx: MutationCtx, service: Doc<"services">, which: What) {
  const one = service[which],
    other = service[which === "calendar" ? "mail" : "calendar"];
  if (!one) return;
  await ctx.db.patch("services", service._id, { [which]: null });
  if (which === "calendar") await stopFollowing(ctx, service.account);
  // Google takes a permission back for the whole app at once, so the other one would stop as well.
  await ctx.scheduler.runAfter(0, internal.google.services.cut, {
    id: one.id,
    revoke: other === null,
    tries: 0,
  });
}

/** Delete all of these at Composio. The last one takes the permission at Google with it. */
export async function cutOff(ctx: Pick<MutationCtx, "scheduler">, ...all: ({ id: string } | null)[]) {
  for (const one of all)
    if (one)
      await ctx.scheduler.runAfter(0, internal.google.services.cut, { id: one.id, revoke: true, tries: 0 });
}

export const cut = internalAction({
  args: { id: v.string(), revoke: v.boolean(), tries: v.number() },
  handler: async (ctx, { id, revoke, tries }) => {
    if (await remove(id, revoke)) return;
    if (tries < CUTS)
      await ctx.scheduler.runAfter(MINUTE * 2 ** tries, internal.google.services.cut, {
        id,
        revoke,
        tries: tries + 1,
      });
    else {
      console.error("A connection could not be deleted at Composio.");
      await report("services.cut", "still_connected");
    }
  },
});

/** Google does not let us in any more: the permission was taken back over there. */
export const lost = internalMutation({
  args: { service: v.id("services"), what, id: v.string() },
  handler: async (ctx, { service: row, what: which, id }) => {
    const service = await ctx.db.get("services", row);
    if (service?.[which]?.id === id) await letGo(ctx, service, which);
  },
});
