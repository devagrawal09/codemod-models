import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "passport",
    ecosystem: "npm",
    modules: [
      "passport"
    ],
    modeledFor: "0.7.x"
  },
  types: {
    "Passport()": [
      "Passport",
      "Authenticator",
      "PassportStatic"
    ]
  },
  guards: [
    {
      api: "authenticate",
      as: "middleware",
      proves: "authentication"
    },
    {
      api: "authorize",
      as: "middleware",
      proves: "authentication"
    },
    {
      api: "Passport().authenticate",
      as: "middleware",
      proves: "authentication"
    },
    {
      api: "Passport().authorize",
      as: "middleware",
      proves: "authentication"
    },
    {
      api: "Authenticator().authenticate",
      as: "middleware",
      proves: "authentication"
    }
  ],
  inert: [
    "initialize",
    "session",
    "use",
    "serializeUser",
    "deserializeUser",
    "unuse",
    "Passport",
    "Authenticator"
  ]
};

/**
 * Passport. `passport.authenticate(strategy, options)` returns middleware that runs a strategy and rejects the
 * request when it fails. `initialize()` and `session()` only set Passport up; they reject nothing.
 */
export function passport() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default passport;
