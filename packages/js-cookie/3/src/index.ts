import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "js-cookie",
    ecosystem: "npm",
    modules: [
      "js-cookie"
    ],
    modeledFor: "3.x"
  },
  switches: [
    {
      api: "set",
      arg: {
        arg: 2,
        option: "secure"
      },
      concern: "cookie-flag",
      unsafe: [
        false
      ]
    },
    {
      api: "set",
      arg: {
        arg: 2,
        option: "sameSite"
      },
      concern: "cookie-flag",
      unsafe: [
        "none",
        "None"
      ]
    },
    {
      api: "withAttributes",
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
      api: "withAttributes",
      arg: {
        arg: 0,
        option: "sameSite"
      },
      concern: "cookie-flag",
      unsafe: [
        "none",
        "None"
      ]
    }
  ],
  inert: [
    "default",
    "get",
    "set",
    "remove",
    "withAttributes",
    "withConverter",
    "withAttributes().set",
    "withConverter().set"
  ]
};

/**
 * js-cookie. `Cookies.set(name, value, attributes)` writes `document.cookie`; `secure` is off unless set.
 * A cookie written from the browser can never be HttpOnly.
 */
export function jsCookie() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jsCookie;
