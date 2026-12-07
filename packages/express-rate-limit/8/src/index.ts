import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "express-rate-limit",
    ecosystem: "npm",
    modules: [
      "express-rate-limit"
    ],
    modeledFor: "8.x"
  },
  guards: [
    {
      api: "rateLimit",
      as: "middleware",
      proves: "rate-limit"
    },
    {
      api: "default",
      as: "middleware",
      proves: "rate-limit"
    }
  ],
  inert: [
    "MemoryStore",
    "ipKeyGenerator"
  ]
};

/**
 * express-rate-limit. `rateLimit(options)` returns middleware that rejects a client that calls too often.
 * It says nothing about who the caller is.
 */
export function expressRateLimit() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default expressRateLimit;
