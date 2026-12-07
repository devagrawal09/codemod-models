import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "open",
    ecosystem: "npm",
    modules: [
      "open"
    ],
    modeledFor: "8.x"
  },
  sinks: [
    {
      api: "default",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the target decides what the operating system opens or runs"
    },
    {
      api: "openApp",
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
        {
          arg: 1,
          option: [
            "app",
            "name"
          ]
        }
      ]
    }
  ],
  actions: [
    {
      api: "default",
      kind: "exec"
    },
    {
      api: "openApp",
      kind: "exec"
    }
  ]
};

/**
 * open 8 (CommonJS: the module is `open`, with `open.openApp` and `open.apps`). `open(target, options)` hands
 * `target` (a URL, a file or an executable) to the operating system's opener, and `openApp(name, options)` starts an
 * application by name.
 */
export function open() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default open;
