import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "winston",
    ecosystem: "npm",
    modules: [
      "winston"
    ],
    modeledFor: "3.x"
  },
  types: {
    "createLogger()": [
      "Logger"
    ]
  },
  sinks: [
    {
      api: "createLogger().log",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().http",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().verbose",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().silly",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().log",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().http",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().verbose",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "createLogger().child().silly",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "log",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "error",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "info",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "http",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "verbose",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    },
    {
      api: "silly",
      kind: "log",
      args: [
        0,
        1,
        2
      ],
      note: "the default logger"
    }
  ],
  inert: [
    "createLogger",
    "format",
    "transports",
    "config",
    "addColors",
    "loggers",
    "Container",
    "createLogger().child",
    "child",
    "configure",
    "add",
    "remove"
  ]
};

/**
 * winston. `const logger = winston.createLogger(options)`; `logger.info(message, ...meta)` or
 * `logger.log(level, message, ...meta)` writes an entry. The module has a default logger with the same methods.
 */
export function winston() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default winston;
