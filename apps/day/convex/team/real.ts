// Real teams, for people with an account. Nobody is in one who did not join, and everybody picks for themselves what the
// others see: when they are busy, or also what with. The server never sends more than that, to an admin neither, and nothing
// at all to anybody who is not in the team.
// elsewhere-ignore-file: who is in a team and what they show is decided for real, and no plan is about it
import { v } from "convex/values";
import type { Infer } from "convex/values";
import { accountOf, newToken, refuse } from "../access";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { atMost } from "../limits";
import { rowsOf } from "../rows";
import { NAME_CHARS } from "../sizes";
import { shows } from "./tables";

/** A team that is somebody else's gets the same answer as one that never was. */
export const NO_TEAM = "There is no team here. Ask whoever invited you for a new link.";
const SIGN_IN = "Sign in first.";
const MEMBERS = 24,
  TEAMS = 20,
  INKS = 7;
const DAY_MS = 24 * 3_600_000;

type Reading = Pick<QueryCtx, "db" | "auth">;
const team = v.id("teams");

const signedIn = async (ctx: Pick<QueryCtx, "auth">) => (await accountOf(ctx)) ?? refuse(SIGN_IN);

/** The one check. Who asks comes from the sign-in, and never from what the page says. */
async function memberOf(
  ctx: Reading,
  given: string,
): Promise<{ team: Doc<"teams">; me: Doc<"teamMembers"> }> {
  const account = await accountOf(ctx),
    id = ctx.db.normalizeId("teams", given);
  const me =
    account !== null && id
      ? await ctx.db
          .query("teamMembers")
          .withIndex("by_account", (q) => q.eq("account", account).eq("team", id))
          .unique()
      : null;
  const found = me && (await ctx.db.get("teams", me.team));
  return found ? { team: found, me } : refuse(NO_TEAM);
}
async function adminOf(ctx: Reading, given: string) {
  const found = await memberOf(ctx, given);
  if (found.me.role !== "admin") refuse("Only an admin can do that.");
  return found;
}

const membersOf = (ctx: Pick<QueryCtx, "db">, id: Id<"teams">) =>
  ctx.db
    .query("teamMembers")
    .withIndex("by_team", (q) => q.eq("team", id))
    .take(MEMBERS);
const teamsOf = (ctx: Pick<QueryCtx, "db">, account: string) =>
  ctx.db
    .query("teamMembers")
    .withIndex("by_account", (q) => q.eq("account", account))
    .take(TEAMS);
const invitedTo = (ctx: Pick<QueryCtx, "db">, invite: string) =>
  ctx.db
    .query("teams")
    .withIndex("by_invite", (q) => q.eq("invite", invite))
    .unique();

const named = (given: string, what: string) => {
  const name = given.trim();
  if (!name) refuse(`Give ${what} a name.`);
  if (name.length > NAME_CHARS) refuse("That name is too long.");
  return name;
};

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const account = await accountOf(ctx);
    if (account === null) return [];
    return await Promise.all(
      (await teamsOf(ctx, account)).map(async ({ team: id }) => ({
        team: id,
        name: (await ctx.db.get("teams", id))!.name,
        people: (await membersOf(ctx, id)).length,
      })),
    );
  },
});

/** A part of somebody's day. Without `titles` there is no title in it, and nothing that says there was one. */
type Part = { from: number; until: number; title?: string };

/** What one member shows the others, and not a word more. */
async function shown(
  ctx: Pick<QueryCtx, "db">,
  member: Doc<"teamMembers">,
  now: number,
): Promise<Part[] | null> {
  const days = await ctx.db
    .query("days")
    .withIndex("by_account", (q) => q.eq("account", member.account))
    .order("desc")
    .take(20);
  const today = days.find(({ midnight }) => midnight <= now && now < midnight + DAY_MS);
  if (!today) return null;
  const people = await rowsOf(ctx, "people", today._id),
    you = people.find(({ role }) => role === "you")?.key;
  // Only what they are at themselves. The other people in somebody's day never joined anything.
  const own = (await rowsOf(ctx, "things", today._id))
    .filter((one) => one.state === "on" && !!you && (one.doer === you || one.with.includes(you)))
    .sort((a, b) => a.start - b.start);
  if (member.shows === "titles")
    return own.map(({ start, end, title }) => ({ from: start, until: end, title }));
  const busy: Part[] = [];
  for (const { start, end } of own) {
    const last = busy.at(-1);
    // Two things in a row are one busy time. How many there are is theirs to tell.
    if (last && start <= last.until) last.until = Math.max(last.until, end);
    else busy.push({ from: start, until: end });
  }
  return busy;
}

export const view = query({
  args: { team: v.string() },
  handler: async (ctx, args) => {
    const { team: found, me } = await memberOf(ctx, args.team);
    const now = Date.now(),
      isAdmin = me.role === "admin";
    const members = await membersOf(ctx, found._id);
    return {
      name: found.name,
      admin: isAdmin,
      /** Whoever has it can join, so only an admin can pass it on. */
      invite: isAdmin ? found.invite : null,
      members: await Promise.all(
        members.map(async (one) => ({
          ...{ id: one._id, name: one.name, role: one.role, ink: one.ink, shows: one.shows },
          you: one._id === me._id,
          /** Null: they have no day here today. */
          day: await shown(ctx, one, now),
        })),
      ),
    };
  },
});

/** What a link invites to, for somebody who has signed in. */
export const invitation = query({
  args: { invite: v.string() },
  handler: async (ctx, { invite }) => {
    const account = await accountOf(ctx);
    const found = account === null ? null : await invitedTo(ctx, invite);
    if (!found) refuse(account === null ? SIGN_IN : NO_TEAM);
    const members = await membersOf(ctx, found._id);
    return {
      team: found._id,
      name: found.name,
      people: members.length,
      in: members.some((one) => one.account === account),
    };
  },
});

async function add(
  ctx: MutationCtx,
  id: Id<"teams">,
  member: { account: string; name: string; role: "admin" | "member"; shows: Infer<typeof shows> },
) {
  if ((await teamsOf(ctx, member.account)).length >= TEAMS)
    refuse("You are in a lot of teams. Leave one first.");
  const others = await membersOf(ctx, id);
  if (others.length >= MEMBERS) refuse(`A team has ${MEMBERS} people at most.`);
  const inks = new Set(others.map(({ ink }) => ink));
  const free = Array.from({ length: INKS }, (_, ink) => ink).find((ink) => !inks.has(ink));
  await ctx.db.insert("teamMembers", { team: id, ...member, ink: free ?? others.length % INKS });
}

export const create = mutation({
  args: { name: v.string(), you: v.string() },
  returns: team,
  handler: async (ctx, { name, you }) => {
    const account = await signedIn(ctx);
    const row = { name: named(name, "the team"), invite: newToken() },
      called = named(you, "yourself");
    await atMost(ctx, "teamPerAccount", account, "That is a lot of new teams.");
    const id = await ctx.db.insert("teams", row);
    await add(ctx, id, { account, name: called, role: "admin", shows: "busy" });
    return id;
  },
});

/** Nobody is put in a team by somebody else. They come with a link, and say what the others may see. */
export const join = mutation({
  args: { invite: v.string(), you: v.string(), shows: v.optional(shows) },
  returns: team,
  handler: async (ctx, { invite, you, shows: choice = "busy" }) => {
    const account = await signedIn(ctx);
    const found = (await invitedTo(ctx, invite)) ?? refuse(NO_TEAM);
    const members = await membersOf(ctx, found._id);
    if (members.some((one) => one.account === account)) return found._id;
    await add(ctx, found._id, { account, name: named(you, "yourself"), role: "member", shows: choice });
    return found._id;
  },
});

/** What the others see of your day. Nobody else can change it for you. */
export const show = mutation({
  args: { team, shows },
  returns: v.null(),
  handler: async (ctx, { team: id, shows: choice }) => {
    const { me } = await memberOf(ctx, id);
    await ctx.db.patch("teamMembers", me._id, { shows: choice });
    return null;
  },
});

/** A new link. The old one opens nothing any more. Without `on` there is none at all. */
export const renew = mutation({
  args: { team, on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { team: id, on }) => {
    const { team: found } = await adminOf(ctx, id);
    await ctx.db.patch("teams", found._id, { invite: on ? newToken() : null });
    return null;
  },
});

export const promote = mutation({
  args: { team, member: v.id("teamMembers") },
  returns: v.null(),
  handler: async (ctx, { team: id, member }) => {
    const { team: found } = await adminOf(ctx, id);
    const other = await otherIn(ctx, found._id, member);
    await ctx.db.patch("teamMembers", other._id, { role: "admin" });
    return null;
  },
});

/** They are out at once, and the link they came with is dead. */
export const remove = mutation({
  args: { team, member: v.id("teamMembers") },
  returns: v.null(),
  handler: async (ctx, { team: id, member }) => {
    const { team: found, me } = await adminOf(ctx, id);
    const other = await otherIn(ctx, found._id, member);
    if (other._id === me._id) refuse("Leave the team instead.");
    await ctx.db.delete("teamMembers", other._id);
    if (found.invite) await ctx.db.patch("teams", found._id, { invite: newToken() });
    return null;
  },
});

async function otherIn(ctx: Pick<QueryCtx, "db">, id: Id<"teams">, member: Id<"teamMembers">) {
  const other = await ctx.db.get("teamMembers", member);
  return other?.team === id ? other : refuse("They are not in this team.");
}

export const leave = mutation({
  args: { team },
  returns: v.null(),
  handler: async (ctx, { team: id }) => {
    await takeOut(ctx, (await memberOf(ctx, id)).me);
    return null;
  },
});

/** Nothing of theirs stays: their day was never copied here. A team always has an admin, and the last one out closes it. */
async function takeOut(ctx: MutationCtx, member: Doc<"teamMembers">) {
  await ctx.db.delete("teamMembers", member._id);
  const [first, ...rest] = await membersOf(ctx, member.team);
  if (!first) await ctx.db.delete("teams", member.team);
  else if (![first, ...rest].some(({ role }) => role === "admin"))
    await ctx.db.patch("teamMembers", first._id, { role: "admin" });
}

/** An account closes. */
export async function leaveAll(ctx: MutationCtx, account: string, before: number) {
  for (const one of await teamsOf(ctx, account)) if (one._creationTime <= before) await takeOut(ctx, one);
}
