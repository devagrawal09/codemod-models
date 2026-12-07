import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cookie",
    ecosystem: "npm",
    modules: [
      "cookie"
    ],
    modeledFor: "0.7.x"
  },
  switches: [
    {
      api: "serialize",
      arg: {
        arg: 2,
        option: "httpOnly"
      },
      concern: "cookie-flag",
      unsafe: [
        false
      ]
    },
    {
      api: "serialize",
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
      api: "serialize",
      arg: {
        arg: 2,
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
    "parse",
    "serialize"
  ]
};

/**
 * cookie 0.7 (CommonJS: `exports.parse`, `exports.serialize`). `parse(header, options)` reads a Cookie header and
 * `serialize(name, value, options)` builds a Set-Cookie header. `httpOnly` and `secure` are off unless set.
 */
export function cookie() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cookie;
