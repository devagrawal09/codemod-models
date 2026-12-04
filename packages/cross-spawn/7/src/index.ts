import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cross-spawn",
    ecosystem: "npm",
    modules: [
      "cross-spawn"
    ],
    modeledFor: "7.x"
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
      api: "spawn",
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
      api: "spawn",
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
      api: "spawn",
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
    }
  ],
  actions: [
    {
      api: "default",
      kind: "exec"
    },
    {
      api: "spawn",
      kind: "exec"
    },
    {
      api: "sync",
      kind: "exec"
    }
  ]
};

/**
 * cross-spawn 7 (CommonJS: the module is `spawn`, with `spawn.spawn` and `spawn.sync`). `spawn(command, args, options)`
 * and `spawn.sync(...)` start `command` with `args` as argv. With `shell: true` the command and its arguments are
 * joined into a shell string without escaping.
 */
export function crossSpawn() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default crossSpawn;
