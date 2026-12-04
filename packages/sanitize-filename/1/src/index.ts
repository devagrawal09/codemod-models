import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "sanitize-filename",
    ecosystem: "npm",
    modules: [
      "sanitize-filename"
    ],
    modeledFor: "1.x"
  },
  sanitizers: [
    {
      api: "default",
      for: [
        "path"
      ],
      note: "the result is one file name: no separator, never `.` or `..`; it can be empty"
    }
  ]
};

/**
 * sanitize-filename. `sanitize(input, { replacement })` removes (or replaces) `/ ? < > \ : * | "`, control
 * characters, names made only of dots and Windows reserved names, and caps the length at 255 bytes. The result
 * can be empty: joined under a directory, an empty name is the directory itself.
 */
export function sanitizeFilename() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default sanitizeFilename;
