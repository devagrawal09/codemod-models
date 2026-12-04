import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "execa",
    ecosystem: "npm",
    modules: [
      "execa"
    ],
    modeledFor: "10.x"
  },
  sinks: [
    {
      api: "execa",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "execaSync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "execaNode",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "$",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "$.sync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "$.s",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "execa()()",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "`execa(options)` returns the same method with those options"
    },
    {
      api: "execa",
      kind: "command",
      variant: "shell",
      args: [
        0,
        1
      ],
      when: {
        arg: {
          arg: 2,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "execa",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      when: {
        arg: {
          arg: 1,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "execaSync",
      kind: "command",
      variant: "shell",
      args: [
        0,
        1
      ],
      when: {
        arg: {
          arg: 2,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "execaSync",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      when: {
        arg: {
          arg: 1,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "execaNode",
      kind: "command",
      variant: "shell",
      args: [
        0,
        1
      ],
      when: {
        arg: {
          arg: 2,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "execaNode",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      when: {
        arg: {
          arg: 1,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "$",
      kind: "command",
      variant: "shell",
      args: [
        0,
        1
      ],
      when: {
        arg: {
          arg: 2,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "$",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      when: {
        arg: {
          arg: 1,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "$.sync",
      kind: "command",
      variant: "shell",
      args: [
        0,
        1
      ],
      when: {
        arg: {
          arg: 2,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "$.sync",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      when: {
        arg: {
          arg: 1,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "$.s",
      kind: "command",
      variant: "shell",
      args: [
        0,
        1
      ],
      when: {
        arg: {
          arg: 2,
          option: "shell"
        },
        equals: true
      }
    },
    {
      api: "$.s",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      when: {
        arg: {
          arg: 1,
          option: "shell"
        },
        equals: true
      }
    }
  ],
  propagators: [
    {
      api: "parseCommandString"
    }
  ],
  actions: [
    {
      api: "execa",
      kind: "exec"
    },
    {
      api: "execaSync",
      kind: "exec"
    },
    {
      api: "execaNode",
      kind: "exec"
    },
    {
      api: "$",
      kind: "exec"
    },
    {
      api: "$.sync",
      kind: "exec"
    },
    {
      api: "$.s",
      kind: "exec"
    },
    {
      api: "execa()()",
      kind: "exec"
    }
  ]
};

/**
 * execa 10. `execa(file, args, options)` starts `file` with `args` as argv, without a shell; `execaSync`, `execaNode`
 * and `$` (with `$.sync`, `$.s`) do the same. In the template form every `${value}` is one argument.
 * `parseCommandString(text)` splits a string into an array. `shell: true` runs a shell string.
 *
 * ```ts
 * await execa("git", ["log", ref]); // argv, no shell
 * await $`git log ${ref}`;           // each value is one argument
 * ```
 */
export function execa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default execa;
