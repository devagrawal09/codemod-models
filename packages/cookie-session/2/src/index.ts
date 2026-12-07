import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cookie-session",
    ecosystem: "npm",
    modules: [
      "cookie-session"
    ],
    modeledFor: "2.x"
  },
  switches: [
    {
      api: "default",
      arg: {
        arg: 0,
        option: "secure"
      },
      concern: "cookie-flag",
      unsafe: [
        false
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "httpOnly"
      },
      concern: "cookie-flag",
      unsafe: [
        false
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "sameSite"
      },
      concern: "cookie-flag",
      unsafe: [
        "none"
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "signed"
      },
      concern: "cookie-flag",
      unsafe: [
        false
      ],
      note: "an unsigned session cookie can be changed by the client"
    }
  ],
  inert: [
    "default"
  ]
};

/**
 * cookie-session. `cookieSession(options)` returns middleware that reads and writes `req.session` from a cookie and
 * lets every request through. `signed: false` stores the session unsigned, so a client can change it.
 */
export function cookieSession() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cookieSession;
