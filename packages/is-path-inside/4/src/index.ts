import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "is-path-inside",
    ecosystem: "npm",
    modules: [
      "is-path-inside"
    ],
    modeledFor: "4.x"
  },
  checks: [
    {
      api: "default",
      for: [
        "path"
      ],
      note: "does not follow symlinks"
    }
  ]
};

/**
 * is-path-inside. `isPathInside(childPath, parentPath)` answers whether `childPath` is inside `parentPath`.
 * It compares the strings after resolving them; it does not follow symlinks.
 */
export function isPathInside() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default isPathInside;
