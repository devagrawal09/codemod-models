import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "execa",
    ecosystem: "npm",
    modules: [
      "execa"
    ],
    modeledFor: "5.x"
  },
  sinks: [
    {
      api: "default",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "sync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "node",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "command",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the text is split on spaces: its first word is the program, the rest its arguments"
    },
    {
      api: "commandSync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the text is split on spaces: its first word is the program, the rest its arguments"
    },
    {
      api: "default",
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
      api: "default",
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
      api: "sync",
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
      api: "sync",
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
      api: "command",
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
      api: "commandSync",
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
      api: "default",
      kind: "exec"
    },
    {
      api: "sync",
      kind: "exec"
    },
    {
      api: "command",
      kind: "exec"
    },
    {
      api: "commandSync",
      kind: "exec"
    },
    {
      api: "node",
      kind: "exec"
    }
  ]
};

/**
 * execa 5 (CommonJS: the module is `execa`, with `execa.sync`, `execa.command`, `execa.commandSync` and `execa.node`).
 * `execa(file, args, options)` and `execa.sync(...)` start `file` with `args` as argv, without a shell.
 * `execa.command(text, options)` and `execa.commandSync(...)` split `text` on spaces: its first word is the program and the
 * rest are its arguments. `execa.node(script, args)` runs a Node.js script and never uses a shell. `shell: true` runs a shell string.
 *
 * ```js
 * await execa("git", ["log", ref]); // argv, no shell
 * await execa.command(`git log ${ref}`); // the text picks the program and its arguments
 * ```
 */
export function execa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default execa;
