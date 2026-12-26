// Convex Auth wants a key pair before anybody can sign in. This makes one for the Convex on your own machine.
//   node local-auth-keys.mjs http://localhost:5173     in the folder of the app, while `npx convex dev` runs
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const settings = {
  JWT_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).trimEnd().replace(/\n/g, " "),
  JWKS: JSON.stringify({ keys: [{ use: "sig", ...publicKey.export({ format: "jwk" }) }] }),
  SITE_URL: process.argv[2],
};
for (const [name, input] of Object.entries(settings)) {
  const { status } = spawnSync("npx", ["convex", "env", "set", name], {
    input,
    stdio: ["pipe", "ignore", "inherit"],
  });
  if (status !== 0) process.exit(1);
}
console.log("Sign-in works now.");
