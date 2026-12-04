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
      ]
    }
  ]
};

/**
 * shell-escape. `shellescape(args)` returns a string a shell reads back as exactly those arguments.
 */
export function shellEscape() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default shellEscape;
