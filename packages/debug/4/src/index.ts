import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "debug",
    ecosystem: "npm",
    modules: [
      "debug"
    ],
    modeledFor: "4.x"
  },
  sinks: [
    {
      api: "default()()",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the format string and its arguments"
    },
    {
      api: "default().extend()()",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    }
  ],
  inert: [
    "default",
    "enable",
    "disable",
    "enabled",
    "default().extend",
    "debug",
    "coerce",
    "selectColor"
  ]
};

/**
 * debug. `const log = debug("app")` makes a logger; `log(format, ...args)` writes a formatted line when the
 * namespace is enabled.
 */
export function debug() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default debug;
