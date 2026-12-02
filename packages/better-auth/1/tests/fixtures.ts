/** A server config shaped like a real app's: an adapter, built-in and own plugins, providers, hooks and a wrapper around the instance. */
export const AUTH = `import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, organization } from "better-auth/plugins";
import { sso } from "@better-auth/sso";
import { desktopAuth } from "./desktop-auth";
import { instrument } from "./otel";

const baseAuth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  plugins: [
    desktopAuth(),
    nextCookies(),
    admin(),
    organization({ ac, roles }),
    sso({ domainVerification: { enabled: true } }),
  ],
  session: {
    cookieCache: { enabled: true, maxAge: 60 },
  },
  socialProviders: {
    github: { clientId: env.GITHUB_ID, clientSecret: env.GITHUB_SECRET },
    gitlab: { clientId: env.GITLAB_ID, clientSecret: env.GITLAB_SECRET },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/oauth2/register") return;
      if (ctx.path.startsWith("/organization/")) return;
    }),
    after: createAuthMiddleware(async (ctx) => {
      switch (ctx.path) {
        case "/callback/:id":
          await onSignIn(ctx.context.newSession);
      }
    }),
  },
  databaseHooks: {
    user: { create: { before: (user) => ({ data: user }), after: async (user) => notify(user) } },
    session: { create: { before: async (session) => ({ data: session }) } },
  },
});

export const auth = instrument(baseAuth) as typeof baseAuth;
`;

/** A React client with plugins, destructured methods exported for the app. */
export const CLIENT = `import { ssoClient } from "@better-auth/sso/client";
import { adminClient, organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  baseURL: getBaseURL(),
  plugins: [adminClient(), organizationClient({ ac, roles }), ssoClient()],
});

export const { signIn, signOut } = authClient;
`;
