import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "shelljs",
    ecosystem: "npm",
    modules: [
      "shelljs"
    ],
    modeledFor: "0.10.x"
  },
  types: {
    "ShellString()": [
      "ShellString",
      "ShellReturnValue"
    ]
  },
  sinks: [
    {
      api: "exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "runs through `sh` (child_process.exec)"
    },
    {
      api: "cmd",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "one program, its arguments as argv; the arguments are globbed unless `set('-f')`"
    },
    {
      api: "ShellString().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "echo().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "cat().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "exec().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "cmd().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "sed().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "grep().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "head().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "tail().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "sort().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "uniq().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "ls().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "find().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "pwd().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "which().exec",
      kind: "command",
      variant: "shell",
      args: [
        0
      ],
      note: "a piped `exec`: runs through `sh` with the result as stdin"
    },
    {
      api: "rm",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "cp",
      kind: "path",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "mv",
      kind: "path",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "mkdir",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "touch",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "ln",
      kind: "path",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "chmod",
      kind: "path",
      args: [
        1,
        2
      ]
    },
    {
      api: "cat",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "head",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "tail",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "sort",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "uniq",
      kind: "path",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "ls",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "find",
      kind: "path",
      args: [
        0,
        1,
        2,
        3
      ]
    },
    {
      api: "cd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "pushd",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "test",
      kind: "path",
      args: [
        1
      ]
    },
    {
      api: "grep",
      kind: "path",
      args: [
        1,
        2,
        3,
        4
      ]
    },
    {
      api: "sed",
      kind: "path",
      args: [
        3,
        4,
        5
      ],
      when: {
        arg: 0,
        equals: "-i"
      },
      note: "with `-i` the files are rewritten in place"
    },
    {
      api: "sed",
      kind: "path",
      args: [
        2
      ],
      unless: {
        arg: 3
      },
      note: "`sed(expression, replacement, file)`"
    },
    {
      api: "ShellString().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ShellString().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "echo().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "echo().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "cat().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "cat().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "exec().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "exec().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "cmd().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "cmd().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "sed().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "sed().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "grep().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "grep().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "head().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "head().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "tail().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "tail().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "sort().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "sort().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "uniq().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "uniq().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ls().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ls().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "find().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "find().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "pwd().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "pwd().toEnd",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "which().to",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "which().toEnd",
      kind: "path",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "exec",
      kind: "exec"
    },
    {
      api: "cmd",
      kind: "exec"
    },
    {
      api: "ShellString().exec",
      kind: "exec"
    },
    {
      api: "echo().exec",
      kind: "exec"
    },
    {
      api: "cat().exec",
      kind: "exec"
    },
    {
      api: "exec().exec",
      kind: "exec"
    },
    {
      api: "cmd().exec",
      kind: "exec"
    },
    {
      api: "sed().exec",
      kind: "exec"
    },
    {
      api: "grep().exec",
      kind: "exec"
    },
    {
      api: "head().exec",
      kind: "exec"
    },
    {
      api: "tail().exec",
      kind: "exec"
    },
    {
      api: "sort().exec",
      kind: "exec"
    },
    {
      api: "uniq().exec",
      kind: "exec"
    },
    {
      api: "ls().exec",
      kind: "exec"
    },
    {
      api: "find().exec",
      kind: "exec"
    },
    {
      api: "pwd().exec",
      kind: "exec"
    },
    {
      api: "which().exec",
      kind: "exec"
    },
    {
      api: "rm",
      kind: "fs-delete"
    },
    {
      api: "cp",
      kind: "fs-write"
    },
    {
      api: "mv",
      kind: "fs-write"
    },
    {
      api: "mkdir",
      kind: "fs-write"
    },
    {
      api: "touch",
      kind: "fs-write"
    },
    {
      api: "ln",
      kind: "fs-write"
    },
    {
      api: "chmod",
      kind: "fs-write"
    },
    {
      api: "sed",
      kind: "fs-write",
      note: "only with `-i`"
    },
    {
      api: "ShellString().to",
      kind: "fs-write"
    },
    {
      api: "ShellString().toEnd",
      kind: "fs-write"
    },
    {
      api: "echo().to",
      kind: "fs-write"
    },
    {
      api: "echo().toEnd",
      kind: "fs-write"
    },
    {
      api: "cat().to",
      kind: "fs-write"
    },
    {
      api: "cat().toEnd",
      kind: "fs-write"
    },
    {
      api: "exec().to",
      kind: "fs-write"
    },
    {
      api: "exec().toEnd",
      kind: "fs-write"
    },
    {
      api: "cmd().to",
      kind: "fs-write"
    },
    {
      api: "cmd().toEnd",
      kind: "fs-write"
    },
    {
      api: "sed().to",
      kind: "fs-write"
    },
    {
      api: "sed().toEnd",
      kind: "fs-write"
    },
    {
      api: "grep().to",
      kind: "fs-write"
    },
    {
      api: "grep().toEnd",
      kind: "fs-write"
    },
    {
      api: "head().to",
      kind: "fs-write"
    },
    {
      api: "head().toEnd",
      kind: "fs-write"
    },
    {
      api: "tail().to",
      kind: "fs-write"
    },
    {
      api: "tail().toEnd",
      kind: "fs-write"
    },
    {
      api: "sort().to",
      kind: "fs-write"
    },
    {
      api: "sort().toEnd",
      kind: "fs-write"
    },
    {
      api: "uniq().to",
      kind: "fs-write"
    },
    {
      api: "uniq().toEnd",
      kind: "fs-write"
    },
    {
      api: "ls().to",
      kind: "fs-write"
    },
    {
      api: "ls().toEnd",
      kind: "fs-write"
    },
    {
      api: "find().to",
      kind: "fs-write"
    },
    {
      api: "find().toEnd",
      kind: "fs-write"
    },
    {
      api: "pwd().to",
      kind: "fs-write"
    },
    {
      api: "pwd().toEnd",
      kind: "fs-write"
    },
    {
      api: "which().to",
      kind: "fs-write"
    },
    {
      api: "which().toEnd",
      kind: "fs-write"
    }
  ],
  inert: [
    "ShellString",
    "pwd",
    "echo",
    "which",
    "tempdir",
    "error",
    "set",
    "config",
    "env",
    "exit",
    "dirs",
    "popd"
  ]
};

/**
 * ShellJS 0.10. `exec(command)` runs `command` through `sh`. `cmd(program, ...args)` runs one program with its
 * arguments as argv (no shell, though the arguments are globbed). `rm`, `mv`, `cp`, `mkdir`, `touch`, `ln`, `chmod`,
 * `sed('-i', ...)` and a result's `.to(file)` / `.toEnd(file)` change files; each path argument may follow an
 * options string such as `'-rf'`.
 *
 * ```js
 * shell.exec(`git log ${ref}`); // a shell string
 * shell.cmd("git", "log", ref); // argv
 * ```
 */
export function shelljs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default shelljs;
