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
      api: "execaCommand",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the string is split on spaces into a program and its arguments"
    },
    {
      api: "execaCommandSync",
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
      api: "execaCommand",
      kind: "exec"
    },
    {
      api: "execaCommandSync",
      kind: "exec"
    },
    {
      api: "$",
      kind: "exec"
    },
    {
      api: "$.sync",
      kind: "exec"
    }
  ]
};

/**
 * execa. `execa(file, args, options)` starts `file` with `args` as argv, without a shell. `execaCommand(text)`
 * splits `text` into a program and arguments. The `$` tag escapes every `${value}`. `shell: true` runs a shell string.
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
