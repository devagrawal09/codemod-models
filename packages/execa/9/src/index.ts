import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "execa",
    ecosystem: "npm",
    modules: [
      "execa"
    ],
    modeledFor: "9.x"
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
      ]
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
    },
    {
      api: "execaCommand",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the text is split on spaces: its first word is the program, the rest its arguments"
    },
    {
      api: "execaCommandSync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the text is split on spaces: its first word is the program, the rest its arguments"
    },
    {
      api: "execaCommand",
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
      api: "execaCommandSync",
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
    },
    {
      api: "execaCommand",
      kind: "exec"
    },
    {
      api: "execaCommandSync",
      kind: "exec"
    }
  ]
};

/**
 * execa 9 (the named exports of execa 6 to 9). As execa 10, plus `execaCommand(text, options)` and
 * `execaCommandSync(...)`, which split `text` on spaces: its first word is the program.
 */
export function execa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default execa;
