import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "pino",
    ecosystem: "npm",
    modules: [
      "pino"
    ],
    modeledFor: "10.x"
  },
  types: {
    "default()": [
      "Logger"
    ],
    "pino()": [
      "Logger"
    ]
  },
  sinks: [
    {
      api: "default().fatal",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().trace",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().fatal",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().trace",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().child().fatal",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().child().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().child().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().child().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().child().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "default().child().trace",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().child().fatal",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().child().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().child().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().child().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().child().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "pino().child().trace",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    }
  ],
  inert: [
    "default",
    "pino",
    "destination",
    "transport",
    "multistream",
    "stdSerializers",
    "default().child",
    "pino().child"
  ]
};

/**
 * pino. `const logger = pino(options)`; `logger.info(obj, msg, ...args)` or `logger.info(msg, ...args)` writes a
 * line. `logger.child(bindings)` makes a logger with the same methods.
 */
export function pino() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pino;
