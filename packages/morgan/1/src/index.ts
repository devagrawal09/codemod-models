import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "morgan",
    ecosystem: "npm",
    modules: [
      "morgan"
    ],
    modeledFor: "1.x"
  },
  inert: [
    "default",
    "token",
    "format",
    "compile"
  ]
};

/**
 * morgan. `morgan(format, options)` returns middleware that writes a line per request and lets it through.
 */
export function morgan() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default morgan;
