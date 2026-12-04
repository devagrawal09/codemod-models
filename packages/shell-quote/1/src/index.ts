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
      ]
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
