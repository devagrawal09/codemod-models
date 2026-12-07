import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "mkdirp",
    ecosystem: "npm",
    modules: [
      "mkdirp"
    ],
    modeledFor: "0.5.x"
  },
  sinks: [
    {
      api: "default",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirp",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirP",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirp.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirP.sync",
      kind: "path",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "default",
      kind: "fs-write"
    },
    {
      api: "sync",
      kind: "fs-write"
    },
    {
      api: "mkdirp",
      kind: "fs-write"
    },
    {
      api: "mkdirP",
      kind: "fs-write"
    },
    {
      api: "mkdirp.sync",
      kind: "fs-write"
    },
    {
      api: "mkdirP.sync",
      kind: "fs-write"
    }
  ]
};

/**
 * mkdirp 0.5 (CommonJS: the module is `mkdirP(dir, opts, callback)`, also as `.mkdirp` and `.mkdirP`, with `.sync`).
 * Each creates `dir` and any missing parents.
 */
export function mkdirp() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default mkdirp;
