import type { Channel } from "../../convex/phone/photon";

/** A link that opens the app with everything filled in. All that is left to do is press send. */
export const WRITES: Record<Channel, (to: string, words: string) => string> = {
  whatsapp: (to, words) => `https://wa.me/${to.replace(/\D/g, "")}?text=${encodeURIComponent(words)}`,
  // The odd "?&" is the one form that both kinds of phone read.
  imessage: (to, words) => `sms:${to}?&body=${encodeURIComponent(words)}`,
};
