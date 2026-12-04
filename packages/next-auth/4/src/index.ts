import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "next-auth",
    ecosystem: "npm",
    modules: [
      "next-auth"
    ],
    modeledFor: "4.x"
  },
  guards: [
    {
      api: "default().auth",
      as: "identity",
      proves: "authentication",
      note: "v5: returns the session or null"
    },
    {
      api: "getServerSession",
      as: "identity",
      proves: "authentication",
      note: "v4"
    },
    {
      api: "getToken",
      as: "identity",
      proves: "authentication",
      note: "next-auth/jwt"
    },
    {
      api: "getSession",
      as: "identity",
      proves: "authentication"
    },
    {
      api: "withAuth",
      as: "middleware",
      proves: "authentication",
      note: "next-auth/middleware (v4)"
    }
  ],
  inert: [
    "default",
    "default().handlers",
    "default().signIn",
    "default().signOut"
  ]
};

/**
 * next-auth. Version 5: `const { auth, handlers, signIn, signOut } = NextAuth(config)`; `auth()` returns the
 * session or null. Version 4: `getServerSession(options)` and `getToken({ req })` do the same.
 */
export function nextAuth() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nextAuth;
