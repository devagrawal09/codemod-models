import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "filenamify",
    ecosystem: "npm",
    modules: [
      "filenamify"
    ],
    modeledFor: "7.x"
  },
  sanitizers: [
    {
      api: "default",
      for: [
        "path"
      ],
      note: "the result is one file name: no separator, never `.` or `..`"
    }
  ],
  propagators: [
    {
      api: "filenamifyPath"
    }
  ]
};

/**
 * filenamify. `filenamify(text)` replaces every character a file name cannot hold, path separators included.
 * `filenamifyPath(path)` does the same to the last part of a path and keeps its directories.
 */
export function filenamify() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default filenamify;
