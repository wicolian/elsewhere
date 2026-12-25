import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

const client = clientOrNull();
const jwks = `https://api.workos.com/sso/jwks/${client}`;

// With no client there is nobody whose word we could take, so nobody is signed in and `account.me` says null.
export default {
  providers: client
    ? [
        {
          type: "customJwt",
          issuer: "https://api.workos.com/",
          algorithm: "RS256",
          jwks,
          applicationID: client,
        },
        {
          type: "customJwt",
          issuer: `https://api.workos.com/user_management/${client}`,
          algorithm: "RS256",
          jwks,
        },
      ]
    : [],
} satisfies AuthConfig;

/** Convex refuses to read a variable that is not set here. Without one, sign-in is simply off. */
function clientOrNull(): string | null {
  try {
    return env.WORKOS_CLIENT_ID ?? null;
  } catch {
    return null;
  }
}
