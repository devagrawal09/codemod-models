import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cookie",
    ecosystem: "npm",
    modules: [
      "cookie"
    ],
    modeledFor: "2.x"
  },
  switches: [
    {
      api: "stringifySetCookie",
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
      api: "stringifySetCookie",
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
      api: "stringifySetCookie",
      arg: {
        arg: 0,
        option: "sameSite"
      },
      concern: "cookie-flag",
      unsafe: [
        "none",
        "None"
      ],
      note: "the value is lower-cased before it is checked"
    }
  ],
  inert: [
    "parseCookie",
    "stringifyCookie",
    "parseSetCookie",
    "stringifySetCookie"
  ]
};

/**
 * cookie 2. `parseCookie`, `stringifyCookie`, `parseSetCookie` and `stringifySetCookie({ name, value, ...attributes })`.
 * Version 2 replaced 1.x's `parse` and `serialize(name, value, options)`.
 */
export function cookie() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cookie;
