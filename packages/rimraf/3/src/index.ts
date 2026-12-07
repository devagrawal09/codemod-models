import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "rimraf",
    ecosystem: "npm",
    modules: [
      "rimraf"
    ],
    modeledFor: "3.x"
  },
  sinks: [
    {
      api: "default",
      kind: "path",
      args: [
        0
      ],
      note: "a glob pattern unless `disableGlob` or `glob: false`"
    },
    {
      api: "sync",
      kind: "path",
      args: [
        0
      ],
      note: "a glob pattern unless `disableGlob` or `glob: false`"
    }
  ],
  actions: [
    {
      api: "default",
      kind: "fs-delete"
    },
    {
      api: "sync",
      kind: "fs-delete"
    }
  ]
};

/**
 * rimraf 3 (CommonJS: the module is `rimraf(pattern, options, callback)`, with `rimraf.sync`). Both delete every path
 * the pattern matches and everything under it; the first argument is a glob pattern unless `disableGlob` (or `glob: false`) is set.
 */
export function rimraf() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default rimraf;
