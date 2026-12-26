import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { ConvexProvider, ConvexReactClient, useConvexAuth, useMutation } from "convex/react";
import { createContext, use, useEffect, useMemo, type ReactNode } from "react";
import { navigate } from "wouter/use-browser-location";
import { api } from "../../convex/_generated/api";
import { visitor } from "./visitor";

const { VITE_CONVEX_URL, VITE_WORKOS_CLIENT_ID } = import.meta.env;
/** Without a server the site still works, on rules alone and in this tab only. */
export const server = VITE_CONVEX_URL ? new ConvexReactClient(VITE_CONVEX_URL) : null;

export type Account = {
  /** off: this copy of the site has no sign-in set up */
  state: "off" | "loading" | "out" | "in";
  name: string | null;
  email: string | null;
  signIn(returnTo?: string): void;
  signOut(): void;
};
const NOBODY: Account = { state: "off", name: null, email: null, signIn() {}, signOut() {} };
const AccountContext = createContext(NOBODY);
export const useAccount = () => use(AccountContext);

export function Server({ children }: { children: ReactNode }) {
  if (!server) return children;
  if (!VITE_WORKOS_CLIENT_ID) return <ConvexProvider client={server}>{children}</ConvexProvider>;
  return (
    <AuthKitProvider
      clientId={VITE_WORKOS_CLIENT_ID}
      // WorkOS keeps its cookie on api.workos.com, which browsers drop as third-party: every reload would sign you out.
      // Until it answers on a domain of ours, the refresh token lives in this site's own storage.
      devMode
      redirectUri={`${location.origin}/callback`}
      onRedirectCallback={({ state }) => navigate(within(state?.returnTo), { replace: true })}
    >
      <ConvexProviderWithAuthKit client={server} useAuth={useAuth}>
        <Known>{children}</Known>
      </ConvexProviderWithAuthKit>
    </AuthKitProvider>
  );
}

/** Where to go after sign-in. It comes back through the address bar, so only a path of this site counts. */
export function within(returnTo: unknown): string {
  if (typeof returnTo !== "string" || !/^\/(?![/\\])/.test(returnTo)) return "/days";
  const url = new URL(returnTo, location.origin);
  return url.origin === location.origin ? url.pathname + url.search : "/days";
}

function Known({ children }: { children: ReactNode }) {
  const { user, isLoading, signIn, signOut } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const claim = useMutation(api.account.claim);
  // What this browser made before signing in is yours from now on.
  useEffect(() => {
    if (isAuthenticated) void claim({ visitor: visitor() });
  }, [isAuthenticated, claim]);

  const account = useMemo<Account>(
    () => ({
      state: isLoading || (user && !isAuthenticated) ? "loading" : user ? "in" : "out",
      name: user && ([user.firstName, user.lastName].filter(Boolean).join(" ") || null),
      email: user && user.email,
      signIn: (returnTo = "/days") => void signIn({ state: { returnTo } }),
      signOut: () => void signOut({ returnTo: location.origin }),
    }),
    [user, isLoading, isAuthenticated, signIn, signOut],
  );
  return <AccountContext value={account}>{children}</AccountContext>;
}
