// The whole conversation on a real Convex, with the pretend Photon in between: link a phone, text the trouble, keep a day,
// pass a message on, hear a yes and a no, and stop. And everything that can go wrong on the way.
//   npx convex dev is running and has the settings `scripts/fake-photon.ts` prints, then: node scripts/text-it.ts
import { AsyncLocalStorage } from "node:async_hooks";
import { ConvexHttpClient } from "convex/browser";
import { ConvexError } from "convex/values";
import { api } from "../convex/_generated/api.js";
import { startPhoton } from "./fake-photon.ts";
import { client, rowsIn, until, URL as CONVEX, wait } from "./live.ts";

const photon = startPhoton({ ...(process.env.PHOTON_HOOK && { hook: process.env.PHOTON_HOOK }) });
await photon.ready;
/** One question at a time. The live client keeps asking, and stumbles over a day that is gone. */
const once = new ConvexHttpClient(CONVEX);

/** The stories run side by side, and each is printed in one piece. */
const lines = new AsyncLocalStorage<string[]>();
const print = (line: string) => void lines.getStore()!.push(line);
const story = (name: string, tell: () => Promise<void>) =>
  lines.run([`\n${name}`], () =>
    tell()
      .catch((error: unknown) => check("it came to an end", false, String(error)))
      .finally(() => console.log(lines.getStore()!.join("\n"))),
  );
let failed = 0;
const check = (what: string, isSo: boolean, more = "") => {
  if (!isSo) failed++;
  print(`${isSo ? "  ok  " : " FAIL "} ${what}${isSo || !more ? "" : `\n        ${more}`}`);
};
const refused = (doing: Promise<unknown>) =>
  doing.then(
    () => "nothing was refused",
    (error: unknown) => (error instanceof ConvexError ? String(error.data) : String(error)),
  );

/** Another phone every time, so that one run does not use up the hour of the next. */
const newNumber = () => `+4477009${String(Math.floor(Math.random() * 1e5)).padStart(5, "0")}`;
const WORDS =
  "Stand-up at 9, dentist at 11, lunch with Maya at 1, pick up Leo at 3, call the bank at 4, dinner with Dad at 7";

/** A day of somebody's own, at 8 in the morning. */
async function newDay() {
  const mine = { visitor: crypto.randomUUID() };
  const day = await client.mutation(api.days.start, { ...mine, midnight: Date.now() - 8 * 3_600_000 });
  await client.mutation(api.words.read.intoDay, { day, ...mine, text: WORDS });
  return { day, ...mine };
}

/** A phone, and what it reads. */
function phoneOf(platform: "whatsapp" | "imessage", handle = newNumber()) {
  let read = 0;
  const fresh = () =>
    photon
      .talk(platform, handle)
      .filter(({ mine }) => !mine)
      .slice(read)
      .map(({ text }) => text);
  /** Everything since the last time, as soon as it is what we wait for. */
  const heard = async (enough = (texts: string[]) => texts.length > 0, most = 40_000) => {
    for (const start = Date.now(); !enough(fresh()) && Date.now() - start < most;) await wait(50);
    const texts = fresh();
    read += texts.length;
    for (const text of texts)
      print(
        text
          .split("\n")
          .map((line) => `          | ${line}`)
          .join("\n"),
      );
    return texts;
  };
  return {
    platform,
    handle,
    heard,
    send: (words: string, odd?: Parameters<typeof photon.text>[2]) =>
      photon.text({ platform, handle }, words, odd),
    /** Whether nothing comes, for longer than an answer ever takes. */
    silent: async () => (await heard(undefined, 4_000)).length === 0,
    /** The days to choose from, and whatever is said before them. */
    offered: async () => (await heard((texts) => texts.some((text) => /\n1\. /.test(text)))).at(-1) ?? "",
    /** A day is kept, and as many messages follow as were announced. */
    async kept(): Promise<[kept: string, forwards: string[]]> {
      const [kept = ""] = await heard();
      const n = ["no", "message", "two", "three", "four", "five", "six"].indexOf(
        /Forward the next (\w+)/.exec(kept)?.[1] ?? "no",
      );
      return [kept, n > 0 ? await heard((texts) => texts.length >= n) : []];
    },
  };
}
type Phone = ReturnType<typeof phoneOf>;
type Mine = Awaited<ReturnType<typeof newDay>>;

const pair = (mine: Mine, { platform, handle }: Phone) =>
  client.action(api.phone.pairing.pair, { ...mine, channel: platform, number: handle });
async function firstWords(mine: Mine) {
  const link = await until(api.phone.pairing.link, mine, (now) => now?.state === "waiting");
  return link?.state === "waiting" ? link.words : "";
}
async function linked(platform: Phone["platform"] = "whatsapp") {
  const mine = await newDay(),
    phone = phoneOf(platform);
  await pair(mine, phone);
  await phone.send(await firstWords(mine));
  await phone.heard();
  return { mine, phone };
}
const tokenIn = (text: string) => /\/r\/(\w+)/.exec(text)?.[1] ?? "";

async function wholeStory() {
  const mine = await newDay(),
    phone = phoneOf("whatsapp");
  await pair(mine, phone);
  const words = await firstWords(mine);
  check(
    "the first words carry a code and no digits",
    /^Link my day: \w+ \w+ \w+$/.test(words) && !/\d/.test(words),
    words,
  );
  await phone.send(words);
  check("the phone hears that it is linked", (await phone.heard())[0]?.startsWith("Linked.") ?? false);
  check(
    "and so does the page",
    (await until(api.phone.pairing.link, mine, (now) => now?.state === "linked"))?.channel === "whatsapp",
  );

  await phone.send("Leo has a fever");
  const offer = await phone.offered();
  check(
    "eight days come back, the first three in the text",
    /no longer works?\. \w+ days still do/.test(offer) && /\n3\. /.test(offer) && !/\n4\. /.test(offer),
    offer,
  );
  check(
    "short enough to read at a red light",
    offer.replace(/https?:\S+/, "").length < 380,
    String(offer.length),
  );
  await phone.send("more");
  check("the others when asked", /^4\. /m.test((await phone.heard())[0] ?? ""));
  const look = /share=(\w+)/.exec(offer)?.[1];
  check(
    "the link opens the day to look at",
    (await once.query(api.days.view, { day: mine.day, share: look })).owner === false,
  );
  check(
    "and not to change",
    (
      await refused(
        client.mutation(api.levers.add, {
          day: mine.day,
          share: look,
          title: "Rob a bank",
          place: "home",
          start: 900,
          minutes: 30,
        }),
      )
    ).startsWith("Only the person"),
  );

  await wait(2_000);
  await phone.send("2");
  let [kept, forwards] = await phone.kept();
  check("a day is kept", kept.startsWith("Kept. Your day works again."), kept);
  const letters = async () => (await once.query(api.days.view, mine)).letters;
  let asked = (await letters()).filter(({ asks, state }) => asks && state === "sent");
  const order = kept.replace(/.* to /, "").split(/, | and /);
  check(
    "the texts to forward come in the order they were announced",
    forwards.length === order.length &&
      forwards.every(
        (text, i) =>
          /^the /i.test(order[i]!) === text.startsWith("Hello") &&
          (/^the /i.test(order[i]!) || text.startsWith(`Hi ${order[i]!.replace(".", "")}`)),
      ),
    `${order.join(" / ")} -> ${forwards.map((text) => text.slice(0, 12)).join(" / ")}`,
  );
  check(
    "one text for each person, with their words and their link and nothing else",
    forwards.length > 0 &&
      forwards.every(
        (text) => /^(Hi|Hello)/.test(text) && text.replace(/\n\nhttp\S+$/, "").indexOf("\n") < 0,
      ),
    JSON.stringify(forwards),
  );

  // Somebody says yes, and somebody says no. A plan that asks only one of them gives us the other one after the no.
  let saidYes = false,
    saidNo = false;
  for (let round = 0; round < 4 && !(saidYes && saidNo); round++) {
    for (const text of forwards.filter(tokenIn)) {
      const answer = saidYes ? "no" : "yes";
      await client.mutation(api.replies.answer, { token: tokenIn(text), answer });
      const heard = await phone.heard();
      if (answer === "yes") {
        saidYes = true;
        check("a yes is passed on", / said yes\.$/.test(heard[0] ?? ""), heard[0]);
      } else {
        saidNo = true;
        check(
          "a no brings new days by itself",
          /can't\. .*days still do/s.test(heard[0] ?? "") ||
            /can't\. Your day still works\./.test(heard[0] ?? ""),
          heard[0],
        );
        break;
      }
    }
    if (saidYes && saidNo) break;
    await phone.send("Maya is ill");
    await phone.offered();
    await wait(4_100);
    await phone.send("1");
    [kept, forwards] = await phone.kept();
    asked = (await letters()).filter(({ asks, state }) => asks && state === "sent");
  }
  check("both answers were heard", saidYes && saidNo, `${asked.length} still open`);

  await phone.send("day");
  check("the day, a line each", /(am|pm|noon) /.test((await phone.heard())[0] ?? ""));
  await phone.send("stop");
  check("stop says goodbye", (await phone.heard())[0]?.startsWith("Unlinked") ?? false);
  await gone(phone, "after stop");
  check("the page offers to link a phone again", (await once.query(api.phone.pairing.link, mine)) === null);
  await phone.send("Leo has a fever");
  check("whoever has stopped hears nothing more", await phone.silent());
  check(
    "nothing can be texted to the day any more",
    (await once.query(api.days.view, mine)).day.wrong !== "Leo has a fever" &&
      !(await once.query(api.phone.pairing.link, mine)),
  );
}

/** The line is back with Photon, and no row on our side knows the number or the conversation. */
async function gone({ platform, handle }: Phone, when: string) {
  const isBack = () =>
    photon.loans.every((loan) => loan.handle !== handle || loan.platform !== platform || loan.released);
  for (let i = 0; i < 100 && !isBack(); i++) await wait(100);
  check(`the line goes back ${when}`, isBack());
  // The row goes in the step after that.
  let left: string[] = [];
  for (let i = 0; i < 20 && (i === 0 || left.length); i++) {
    await wait(300);
    left = (await everything()).filter((row) => row.includes(handle.slice(1)));
  }
  check(`no row has the number ${when}`, left.length === 0, left[0]);
}

/** Every place where a number could have been left lying about. */
async function everything(): Promise<string[]> {
  const tables = [
    ...["phones", "texts", "_scheduled_functions"].map((table) => rowsIn(table)),
    ...["inbound", "outbox", "spaces", "carried"].map((table) => rowsIn(table, "photon")),
  ];
  return (await Promise.all(tables)).flat().map((row) => JSON.stringify(row));
}

async function badDeliveries() {
  const { mine, phone } = await linked();
  check(
    "a wrong signature is turned away",
    (await phone.send("Leo has a fever", {
      secret: `whsec_${Buffer.from("another secret, just as long as ours").toString("base64")}`,
    })) === 401,
  );
  await wait(1_500);
  check("and changes nothing", (await once.query(api.days.view, mine)).day.wrong === null);

  const twice = { id: `msg_${crypto.randomUUID()}` };
  await phone.send("Leo has a fever", twice);
  const first = await phone.offered();
  await phone.send("Leo has a fever", twice);
  check("the same delivery twice is answered once", /\n1\. /.test(first) && (await phone.silent()));

  const stranger = phoneOf("whatsapp");
  // Only Photon's own mistake could bring this here, because nobody lent this phone a line.
  photon.loans.push({
    id: "sla_stranger",
    platform: "whatsapp",
    handle: stranger.handle,
    line: "+15550100099",
    heard: true,
    released: false,
  });
  await stranger.send("Leo has a fever");
  check(
    "an unknown phone is told how to link",
    (await stranger.heard())[0]?.startsWith("This phone is not linked") ?? false,
  );
  await stranger.send("", { content: { type: "message.read" } });
  check("somebody reading it is no reason to talk", await stranger.silent());
  await phone.send("", { content: { type: "attachment" } });
  check(
    "a picture gets a plain answer",
    (await phone.heard())[0]?.startsWith("I can only read words") ?? false,
  );
  await client.mutation(api.days.forget, mine);
  check(
    "deleting the day says goodbye to the phone",
    (await phone.heard())[0]?.startsWith("Your day is deleted") ?? false,
  );
  await gone(phone, "after the day is deleted");
}

async function oldNumbers() {
  const { mine, phone } = await linked("imessage");
  await phone.send("2");
  check(
    "a number without days to choose from",
    (await phone.heard())[0]?.startsWith("Your day works") ?? false,
  );
  await phone.send("Leo has a fever");
  await phone.offered();
  const before = Date.now();
  // Two texts right after each other are one trouble. The number comes while the eight are still working.
  await phone.send("Maya is ill");
  await phone.send("and the dentist moved to 2");
  await wait(1_900);
  await phone.send("1");
  const heard = await phone.heard((texts) => texts.some((text) => /\n1\. /.test(text)));
  check(
    "a number while the eight are at work keeps nothing",
    heard.every((text) => !text.startsWith("Kept")),
    heard.join(" / "),
  );
  const last = heard.at(-1) ?? "";
  check("and the new days still come", /\n1\. /.test(last), last);
  await phone.send("1", { at: before, id: `msg_${crypto.randomUUID()}` });
  check(
    "an old number does not pick from the new days",
    (await phone.heard())[0]?.startsWith("Those are new days.") ?? false,
  );
  await phone.send("9");
  await wait(100);
  check(
    "a number that is not there",
    /There is no 9|Those are new days/.test((await phone.heard())[0] ?? ""),
  );

  // The day changes on the page after the days were sent.
  await wait(4_000);
  await client.mutation(api.words.read.intoDay, { ...mine, text: "Meet the landlord at 5" });
  await phone.send("1");
  const changed = await phone.offered();
  check(
    "a day that is no longer open is not kept, and new ones come",
    /no longer open\.|has changed since/.test(changed),
    changed,
  );
  await wait(4_500);
  await phone.send("1");
  await phone.send("3");
  const [kept, forwards] = await phone.kept();
  check(
    "of two numbers one counts, once",
    kept.startsWith("Kept") && forwards.every((text) => !text.startsWith("Kept")) && (await phone.silent()),
    kept,
  );
  await client.mutation(api.phone.pairing.unlink, mine);
  check(
    "unlinking on the page tells the phone",
    (await phone.heard())[0]?.startsWith("Unlinked on your day") ?? false,
  );
  await gone(phone, "after unlinking on the page");
}

async function codes() {
  const { mine, phone } = await linked();
  const other = await newDay(),
    thief = phoneOf("whatsapp");
  await pair(other, phone);
  const words = await firstWords(other);
  await phone.send(words);
  check("the same phone moves to another day", (await phone.heard())[0]?.startsWith("Linked.") ?? false);
  check("and lets go of the first", (await once.query(api.phone.pairing.link, mine)) === null);
  check("on the line it had", photon.loans.filter((loan) => loan.handle === phone.handle).length === 1);
  await pair(mine, thief);
  await thief.send(words);
  check("a code works once", (await thief.heard())[0]?.startsWith("That code does not work") ?? false);
  await thief.send("stop");
  await thief.heard();
  check(
    "whoever only typed the number has linked nothing",
    (await once.query(api.phone.pairing.link, mine))?.state === "waiting",
  );
  check(
    "a number without its country is refused",
    (await refused(pair(mine, phoneOf("whatsapp", "0770 0900123")))).startsWith("Write the number"),
  );
  check(
    "nobody else can link a phone to a day",
    (await refused(pair({ ...mine, visitor: crypto.randomUUID() }, thief))).startsWith(
      "There is no day here",
    ),
  );
  check(
    "or see that there is one",
    (await refused(once.query(api.phone.pairing.link, { ...other, visitor: crypto.randomUUID() }))).startsWith(
      "There is no day here",
    ),
  );
  for (const one of [mine, other]) await client.mutation(api.days.forget, one);
  await gone(phone, "after both days are deleted");
  await gone(thief, "when the code was never used");
}

async function allTaken() {
  const mine = await newDay(),
    before = photon.loans.length;
  for (let i = 0; i < 25; i++)
    photon.loans.push({
      id: `sla_${i}`,
      platform: "imessage",
      handle: `+1555${i}`,
      line: "+15550109999",
      heard: false,
      released: false,
    });
  check(
    "it says so plainly",
    (await refused(pair(mine, phoneOf("imessage")))) ===
      "Every number we have on iMessage is taken right now. Try again in an hour.",
  );
  check("and nothing stays behind", (await once.query(api.phone.pairing.link, mine)) === null);
  photon.loans.splice(before, 25);
  await client.mutation(api.days.forget, mine);
}

const began = Date.now();
await Promise.all([
  story("The whole story", wholeStory),
  story("Deliveries that are not what they seem", badDeliveries),
  story("Numbers that come late", oldNumbers),
  story("Codes", codes),
]);
await story("All lines taken", allTaken);
console.log(
  `\n${failed ? `${failed} did not hold` : "Everything held"}, in ${((Date.now() - began) / 1000).toFixed(0)} s.`,
);
photon.stop();
await client.close();
process.exit(failed ? 1 : 0);
