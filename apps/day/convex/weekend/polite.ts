// A toy says what somebody typed, perhaps to somebody who never asked for it. So there are words that it keeps to itself. The
// page looks at this too, before it sends anything.
const NEVER = [
  /\bf+[u*@v]+c*k+|\bfc?k(ing|er|ed)?\b|\bf\*+|\bf[\W_]+u[\W_]+c[\W_]+k\b|motherf/,
  /\bs+h+[i1*!]+t|\bbullsh/,
  /\bb[i1*!]t?ch/,
  /\ba+[s$]{2,}h+o+l+e|\barseh/,
  /\bc[u*]nts?\b/,
  /\bdick(head)?s?\b|\bpuss(y|ies)\b|\bcocksuck|\bwank/,
  /\bbastards?\b|\bwhores?\b|\bsluts?\b/,
  /\bn[i1]gg|\bfag(got)?s?\b|\bretard(ed|s)?\b|\bk[i1]kes?\b|\btrann(y|ies)\b|\bpaki\b/,
  /\brap(e|ed|ist)\b|\bporn|\bnudes?\b|\bblow ?jobs?\b|\bhorny\b|\bsex(y|ual|t)?\b/,
  /\bkys\b|\bkill (you|your ?sel(f|ves)|him|her|them)\b|\bi hate you\b/,
];

/** What the page says instead. */
export const BLUSHED = "The toy blushed. Try it in nicer words.";

export const isRude = (says: string) => {
  const plain = says.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return NEVER.some((one) => one.test(plain));
};
