import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "validator",
    ecosystem: "npm",
    modules: [
      "validator"
    ],
    modeledFor: "13.x"
  },
  checks: [
    {
      api: "isInt",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isNumeric",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isDecimal",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isFloat",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isUUID",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isAlphanumeric",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ],
      note: "strict only without the `ignore` option, which lets the ignored characters through"
    },
    {
      api: "isAlpha",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ],
      note: "strict only without the `ignore` option, which lets the ignored characters through"
    },
    {
      api: "isHexadecimal",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isMongoId",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isBoolean",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isIn",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isULID",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isSlug",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isISO8601",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "isDate",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ],
      note: "the default format passes `/`"
    }
  ],
  sanitizers: [
    {
      api: "toInt",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "toFloat",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "toBoolean",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "toDate",
      for: [
        "sql",
        "nosql",
        "command",
        "path",
        "url",
        "html",
        "code",
        "redirect"
      ]
    },
    {
      api: "escape",
      for: [
        "html"
      ]
    }
  ],
  propagators: [
    {
      api: "trim"
    },
    {
      api: "ltrim"
    },
    {
      api: "rtrim"
    },
    {
      api: "normalizeEmail"
    },
    {
      api: "unescape"
    },
    {
      api: "stripLow"
    },
    {
      api: "blacklist"
    }
  ],
  inert: [
    "isURL",
    "isFQDN",
    "isIP",
    "isEmail",
    "isEmpty",
    "isLength",
    "contains",
    "equals",
    "matches"
  ]
};

/**
 * validator. `isInt`, `isUUID`, `isAlphanumeric`, `isIn(text, values)` and their relatives answer whether a
 * string has a strict shape. `toInt`, `toFloat`, `toBoolean` and `toDate` convert, and `escape` escapes HTML.
 */
export function validator() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default validator;
