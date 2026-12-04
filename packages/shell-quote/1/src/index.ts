import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "shell-quote",
    ecosystem: "npm",
    modules: [
      "shell-quote"
    ],
    modeledFor: "1.x"
  },
  sanitizers: [
    {
      api: "quote",
      for: [
        "command"
      ],
      note: "each string becomes one shell word: no quote, `$`, `;`, `|`, space or newline in it is read by the shell. A value that starts with `-` is still read as an option by the program, and a quoted program name still runs"
    }
  ],
  propagators: [
    {
      api: "parse"
    }
  ]
};

/**
 * shell-quote. `quote(args)` returns a string a shell reads back as exactly those arguments. `parse(text)`
 * splits a command line and carries its input.
 */
export function shellQuote() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default shellQuote;
