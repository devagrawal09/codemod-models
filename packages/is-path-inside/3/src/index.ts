import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "is-path-inside",
    ecosystem: "npm",
    modules: [
      "is-path-inside"
    ],
    modeledFor: "3.x"
  },
  checks: [
    {
      api: "default",
      for: [
        "path"
      ],
      note: "lexical: `..` and absolute paths are caught; a symlink inside the parent that points outside is not"
    }
  ]
};

/**
 * is-path-inside 3 (CommonJS: the module is `isPathInside(childPath, parentPath)`). It answers whether `childPath` is
 * inside `parentPath` after resolving both against the working directory; it does not follow symlinks, and a path
 * equal to the parent is not inside.
 */
export function isPathInside() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default isPathInside;
