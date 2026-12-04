import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cors",
    ecosystem: "npm",
    modules: [
      "cors"
    ],
    modeledFor: "2.x"
  },
  switches: [
    {
      api: "default",
      arg: {
        arg: 0,
        option: "origin"
      },
      concern: "cors",
      unsafe: [
        true,
        "*"
      ],
      note: "reflects or allows any origin; dangerous with credentials: true"
    }
  ],
  inert: [
    "default"
  ]
};

/**
 * cors. `cors(options)` returns middleware that sets `Access-Control-Allow-*` headers. `origin: true` reflects the
 * request's origin; `origin: "*"` (the default) allows any origin. Either is dangerous with `credentials: true`.
 */
export function cors() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cors;
