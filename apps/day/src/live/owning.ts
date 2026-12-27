// What only the owner of a day can do with it: share it, delete it, sign its messages, and connect their own things to it.
import { useAction, useConvex, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useBring, useService, useSync, zoneHere, type Brought } from "./calendar";
import { attempt, orTell, sentence, type Tell } from "./problem";
import type { OwnCalendar, Owning, OwnMail, OwnPhone } from "./types";
import { visitor } from "./visitor";

type Options = {
  /** null for a sample day, and for a guest */
  day: Id<"days"> | null;
  byMail: boolean;
  /** Both are about where this tab goes, so the page knows them. */
  rephrase: Owning["rephrase"];
  /** The words the day was made of. */
  said: string | null;
  restart(): void;
  brought: Brought | null;
  tell: Tell;
};

export function useOwning({ day, byMail, rephrase, said, restart, brought, tell }: Options): Owning | null {
  const convex = useConvex();
  const calendar = useOwnCalendar(day, brought, tell);
  const mail = useOwnMail(day, byMail, tell);
  const phone = useOwnPhone(day, tell);
  const films = useQuery(api.agents.film.on, day ? {} : "skip");
  if (!day) return null;
  const mine = { day, visitor: visitor() };
  return {
    ...{ rephrase, calendar, mail, phone },
    readAgain: said
      ? () => void orTell(tell, () => convex.mutation(api.words.read.intoDay, { ...mine, text: said }))
      : null,
    async share(on) {
      let link: string | null = null;
      await orTell(tell, async () => {
        link = await convex.mutation(api.days.share, { ...mine, on });
      });
      return link && `${location.origin}/day/${day}?share=${link}`;
    },
    async forget() {
      await orTell(tell, () => convex.mutation(api.days.forget, mine));
      restart();
    },
    sign: (name) => attempt(() => convex.mutation(api.days.sign, { ...mine, name })),
    passOn({ id: letter }) {
      if (letter)
        void orTell(tell, () => convex.mutation(api.letters.passOn, { letter, visitor: mine.visitor }));
    },
    film: films
      ? async ({ id: letter }, toy) =>
          // Why not does not matter to them: they see a film of another toy instead.
          !!letter &&
          (await attempt(() =>
            convex.mutation(api.agents.film.make, { letter, toy, visitor: mine.visitor }),
          )) === null
      : null,
  };
}

/** The calendar this day came from. It hears of nothing until its owner says so. */
function useOwnCalendar(day: Id<"days"> | null, first: Brought | null, tell: Tell): OwnCalendar | null {
  const { connected } = useService("calendar");
  // Whoever looks at a day of their own wants it as it is now.
  useSync();
  const due = useQuery(api.google.calendar.due, day && connected ? { day } : "skip");
  const open = useQuery(api.google.adding.open, day && connected ? { day } : "skip");
  const add = useAction(api.google.adding.add);
  const write = useAction(api.google.calendar.write);
  const putBack = useAction(api.google.calendar.putBack);
  const bring = useBring();
  const [brought, setBrought] = useState(first);
  if (!day || !due) return null;
  const orElse = async <T>(act: () => Promise<T>, otherwise: T) => {
    try {
      return await act();
    } catch (error) {
      tell(sentence(error));
      return otherwise;
    }
  };
  return {
    ...{ due, brought },
    ...(open ?? { fresh: [], added: 0 }),
    add: () => orElse(async () => (await add({ day, zone: zoneHere() })).left, []),
    write: () => orElse(async () => (await write({ day })).left, []),
    putBack: () => orElse(async () => (await putBack({ day })).left, []),
    again: () => orElse(async () => setBrought(await bring({ day })), undefined),
  };
}

/** Your own mailbox, for the messages of the plan you keep. */
function useOwnMail(day: Id<"days"> | null, on: boolean, tell: Tell): OwnMail | null {
  const { possible, connected = false } = useService("mail");
  const set = useMutation(api.letters.byMail);
  if (!day || !possible) return null;
  return { connected, on, set: (on) => void orTell(tell, () => set({ day, on })) };
}

/** The phone this day can be texted from. */
function useOwnPhone(id: Id<"days"> | null, tell: Tell): OwnPhone | null {
  const apps = useQuery(api.phone.pairing.on);
  const day = id && { day: id, visitor: visitor() };
  const link = useQuery(api.phone.pairing.link, day && apps?.length ? day : "skip");
  const pair = useAction(api.phone.pairing.pair);
  const unlink = useMutation(api.phone.pairing.unlink);
  if (!day || !apps?.length || link === undefined) return null;
  return {
    apps,
    link: link && (({ channel: app, ...rest }) => ({ app, ...rest }))(link),
    pair: (app, number) => pair({ ...day, channel: app, number }).catch(sentence),
    unlink: () => void orTell(tell, () => unlink(day)),
  };
}
