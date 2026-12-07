import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "express-session",
    ecosystem: "npm",
    modules: [
      "express-session"
    ],
    modeledFor: "1.x"
  },
  switches: [
    {
      api: "default",
      arg: {
        arg: 0,
        option: [
          "cookie",
          "secure"
        ]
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
        option: [
          "cookie",
          "secure"
        ]
      },
      concern: "cookie-flag",
      unsafe: "absent",
      note: "Secure is not set by default"
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: [
          "cookie",
          "httpOnly"
        ]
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
        option: [
          "cookie",
          "sameSite"
        ]
      },
      concern: "cookie-flag",
      unsafe: [
        "none"
      ]
    }
  ],
  inert: [
    "default",
    "Store",
    "MemoryStore",
    "Cookie",
    "Session"
  ]
};

/**
 * express-session. `session(options)` returns middleware that loads `req.session` and lets every request through.
 * `cookie.secure` is off unless set; `cookie.httpOnly` is on unless set to `false`.
 */
export function expressSession() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default expressSession;
