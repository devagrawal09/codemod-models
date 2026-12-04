import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "serve-static",
    ecosystem: "npm",
    modules: [
      "serve-static"
    ],
    modeledFor: "2.x"
  },
  sinks: [
    {
      api: "default",
      kind: "path",
      args: [
        0
      ]
    }
  ]
};

/**
 * serve-static. `serveStatic(root, options)` returns middleware that serves files under `root`. Request paths
 * cannot leave `root`; the `root` argument itself decides what is served.
 */
export function serveStatic() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default serveStatic;
