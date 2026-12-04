import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "foreground-child",
    ecosystem: "npm",
    modules: [
      "foreground-child"
    ],
    modeledFor: "4.x"
  },
  sinks: [
    {
      api: "foregroundChild",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "default",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "foregroundChild",
      kind: "exec"
    },
    {
      api: "default",
      kind: "exec"
    }
  ]
};

/**
 * foreground-child. `foregroundChild(program, args, options)` starts `program` with `args` as argv.
 */
export function foregroundChild() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default foregroundChild;
