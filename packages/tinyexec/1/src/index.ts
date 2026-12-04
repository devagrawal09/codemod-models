import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "tinyexec",
    ecosystem: "npm",
    modules: [
      "tinyexec"
    ],
    modeledFor: "1.x"
  },
  sinks: [
    {
      api: "x",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "exec",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "xSync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "x",
      kind: "exec"
    },
    {
      api: "exec",
      kind: "exec"
    },
    {
      api: "xSync",
      kind: "exec"
    }
  ]
};

/**
 * tinyexec. `x(command, args, options)` (also exported as `exec`) and `xSync` start `command` with `args` as argv.
 */
export function tinyexec() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default tinyexec;
