const WHO =
  "in.?laws|friends|guys|lads|girls|boys|folks|people|guests?|team|crew|group|gang|class|band|staff|colleagues|coworkers|clients?|customers?|investors?|buyers?|attendees|visitors?|speakers?|judges?|panel|board|audience|neighbours|neighbors|parents of .+|parents|flatmates|housemates|roommates|friends|mates|couple|owners?|others|everybody|everyone";
const CROWD = new RegExp(`(?:^|\\s)(?:${WHO})$`, "i"),
  COUNTED = /^(?:the |my |your |our )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten|twelve|dozen) /i;

/** "The six friends", "the client", "investors": you meet them. Nobody sends them to the shop, or leaves a child with them. */
export const isCrowd = ({ name }: { name: string }): boolean =>
  CROWD.test(name.trim()) || COUNTED.test(name.trim());
