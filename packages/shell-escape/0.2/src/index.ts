import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "shell-escape",
    ecosystem: "npm",
    modules: [
      "shell-escape"
    ],
    modeledFor: "0.2.x"
  },
  sanitizers: [
    {
      api: "default",
      for: [
        "command"
      ],
      note: "each string becomes one shell word: no quote, `$`, `;`, `|`, space or newline in it is read by the shell. A value that starts with `-` is still read as an option by the program, and a quoted program name still runs. An empty string is dropped, so later words move one place"
    }
  ]
};

/**
 * shell-escape. `shellescape(args)` returns a string a shell reads back as those arguments, except that an
 * empty string is dropped.
 */
export function shellEscape() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default shellEscape;
