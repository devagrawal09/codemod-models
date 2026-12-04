import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "send",
    ecosystem: "npm",
    modules: [
      "send"
    ],
    modeledFor: "1.x"
  },
  sinks: [
    {
      api: "default",
      kind: "path",
      args: [
        1
      ],
      unless: {
        arg: {
          arg: 2,
          option: "root"
        }
      }
    }
  ],
  inert: [
    "default().pipe",
    "default().on"
  ]
};

/**
 * send. `send(req, path, options)` streams the file at `path`. With `options.root`, `path` is resolved under
 * `root` and a path that leaves it is refused.
 */
export function send() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default send;
