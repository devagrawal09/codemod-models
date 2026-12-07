import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cross-spawn",
    ecosystem: "npm",
    modules: [
      "cross-spawn"
    ],
    modeledFor: "8.x"
  },
  sinks: [
    {
      api: "spawn",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
    },
    {
      api: "spawnSync",
      kind: "command",
      variant: "argv",
      args: [
        0
      ]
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
      api: "spawnSync",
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
      api: "spawnSync",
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
      api: "spawn",
      kind: "exec"
    },
    {
      api: "spawnSync",
      kind: "exec"
    }
  ]
};

/**
 * cross-spawn 8 (an ES module with the named exports `spawn` and `spawnSync`). `spawn(command, args, options)` and
 * `spawnSync(...)` start `command` with `args` as argv. With `shell: true` the command and its arguments are joined
 * into a shell string without escaping.
 */
export function crossSpawn() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default crossSpawn;
