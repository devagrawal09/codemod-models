import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "rimraf",
    ecosystem: "npm",
    modules: [
      "rimraf"
    ],
    modeledFor: "6.x"
  },
  sinks: [
    {
      api: "rimraf",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rimrafSync",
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
      api: "native",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "nativeSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "manual",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "manualSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "windows",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "windowsSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "posix",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "posixSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "moveRemove",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "moveRemoveSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rimraf.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "native.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "manual.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "windows.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "posix.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "moveRemove.sync",
      kind: "path",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "rimraf",
      kind: "fs-delete"
    },
    {
      api: "rimrafSync",
      kind: "fs-delete"
    },
    {
      api: "sync",
      kind: "fs-delete"
    },
    {
      api: "native",
      kind: "fs-delete"
    },
    {
      api: "nativeSync",
      kind: "fs-delete"
    },
    {
      api: "manual",
      kind: "fs-delete"
    },
    {
      api: "manualSync",
      kind: "fs-delete"
    },
    {
      api: "windows",
      kind: "fs-delete"
    },
    {
      api: "windowsSync",
      kind: "fs-delete"
    },
    {
      api: "posix",
      kind: "fs-delete"
    },
    {
      api: "posixSync",
      kind: "fs-delete"
    },
    {
      api: "moveRemove",
      kind: "fs-delete"
    },
    {
      api: "moveRemoveSync",
      kind: "fs-delete"
    },
    {
      api: "rimraf.sync",
      kind: "fs-delete"
    },
    {
      api: "native.sync",
      kind: "fs-delete"
    },
    {
      api: "manual.sync",
      kind: "fs-delete"
    },
    {
      api: "windows.sync",
      kind: "fs-delete"
    },
    {
      api: "posix.sync",
      kind: "fs-delete"
    },
    {
      api: "moveRemove.sync",
      kind: "fs-delete"
    }
  ],
  inert: [
    "isRimrafOptions",
    "assertRimrafOptions"
  ]
};

/**
 * rimraf 6. `rimraf(path, options)` and its sync and strategy variants (`native`, `manual`, `windows`, `posix`,
 * `moveRemove`) delete `path` (a string or an array) and everything under it. With `glob: true` the path is a pattern.
 */
export function rimraf() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default rimraf;
