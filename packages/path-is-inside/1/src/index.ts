import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "path-is-inside",
    ecosystem: "npm",
    modules: [
      "path-is-inside"
    ],
    modeledFor: "1.x"
  },
  checks: [
    {
      api: "default",
      for: [
        "path"
      ]
    }
  ]
};

/**
 * path-is-inside. `pathIsInside(thePath, potentialParent)` answers whether `thePath` is inside `potentialParent`.
 */
export function pathIsInside() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pathIsInside;
