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
    ],
    "Authenticator()": [
      "Authenticator"
    ]
  },
  guards: [
    {
      api: "authenticate",
      as: "middleware",
      proves: "authentication",
      note: "answers 401 or redirects to failureRedirect when no strategy succeeds; with a custom callback the callback decides"
    },
    {
      api: "authorize",
      as: "middleware",
      proves: "authentication",
      note: "answers 401 or redirects to failureRedirect when no strategy succeeds; with a custom callback the callback decides"
    },
    {
      api: "Passport().authenticate",
      as: "middleware",
      proves: "authentication",
      note: "answers 401 or redirects to failureRedirect when no strategy succeeds; with a custom callback the callback decides"
    },
    {
      api: "Passport().authorize",
      as: "middleware",
      proves: "authentication",
      note: "answers 401 or redirects to failureRedirect when no strategy succeeds; with a custom callback the callback decides"
    },
    {
      api: "Authenticator().authenticate",
      as: "middleware",
      proves: "authentication",
      note: "answers 401 or redirects to failureRedirect when no strategy succeeds; with a custom callback the callback decides"
    },
    {
      api: "Authenticator().authorize",
      as: "middleware",
      proves: "authentication",
      note: "answers 401 or redirects to failureRedirect when no strategy succeeds; with a custom callback the callback decides"
    }
  ],
  inert: [
    "initialize",
    "session",
    "use",
    "serializeUser",
    "deserializeUser",
    "transformAuthInfo",
    "framework",
    "unuse",
    "Passport",
    "Authenticator",
    "Strategy",
    "strategies.SessionStrategy"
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
