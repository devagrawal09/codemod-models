import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "mkdirp",
    ecosystem: "npm",
    modules: [
      "mkdirp"
    ],
    modeledFor: "3.x"
  },
  sinks: [
    {
      api: "mkdirp",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirpSync",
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
      api: "mkdirpNative",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirpNativeSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirpManual",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirpManualSync",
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
      api: "mkdirpNative.sync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirpManual.sync",
      kind: "path",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "mkdirp",
      kind: "fs-write"
    },
    {
      api: "mkdirpSync",
      kind: "fs-write"
    },
    {
      api: "sync",
      kind: "fs-write"
    },
    {
      api: "native",
      kind: "fs-write"
    },
    {
      api: "nativeSync",
      kind: "fs-write"
    },
    {
      api: "manual",
      kind: "fs-write"
    },
    {
      api: "manualSync",
      kind: "fs-write"
    },
    {
      api: "mkdirpNative",
      kind: "fs-write"
    },
    {
      api: "mkdirpNativeSync",
      kind: "fs-write"
    },
    {
      api: "mkdirpManual",
      kind: "fs-write"
    },
    {
      api: "mkdirpManualSync",
      kind: "fs-write"
    },
    {
      api: "mkdirp.sync",
      kind: "fs-write"
    },
    {
      api: "native.sync",
      kind: "fs-write"
    },
    {
      api: "manual.sync",
      kind: "fs-write"
    },
    {
      api: "mkdirpNative.sync",
      kind: "fs-write"
    },
    {
      api: "mkdirpManual.sync",
      kind: "fs-write"
    }
  ],
  inert: [
    "useNative",
    "useNativeSync"
  ]
};

/**
 * mkdirp 3. `mkdirp(path, options)` and its sync, native and manual variants create `path` and any missing parents.
 */
export function mkdirp() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default mkdirp;
