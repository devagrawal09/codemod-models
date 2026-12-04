import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "shlex",
    ecosystem: "npm",
    modules: [
      "shlex"
    ],
    modeledFor: "3.x"
  },
  sanitizers: [
    {
      api: "quote",
      for: [
        "command"
      ]
    },
    {
      api: "join",
      for: [
        "command"
      ]
    }
  ],
  propagators: [
    {
      api: "split"
    }
  ]
};

/**
 * shlex. `quote(text)` and `join(args)` return a string a shell reads back as exactly those arguments.
 * `split(text)` splits a command line and carries its input.
 */
export function shlex() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default shlex;
