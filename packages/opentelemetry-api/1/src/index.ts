import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@opentelemetry/api",
    ecosystem: "npm",
    modules: [
      "@opentelemetry/api"
    ],
    modeledFor: "1.x"
  },
  sinks: [
    {
      api: "diag.error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.verbose",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.createComponentLogger().error",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.createComponentLogger().warn",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.createComponentLogger().info",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.createComponentLogger().debug",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "diag.createComponentLogger().verbose",
      kind: "log",
      args: [
        0,
        1,
        2
      ]
    },
    {
      api: "logs.getLogger().emit",
      kind: "log",
      args: [
        {
          arg: 0,
          option: "body"
        }
      ]
    }
  ],
  inert: [
    "trace",
    "context",
    "propagation",
    "metrics",
    "diag.setLogger",
    "diag.disable",
    "diag.createComponentLogger",
    "logs.getLogger",
    "trace.getTracer",
    "trace.getActiveSpan",
    "context.active",
    "context.with",
    "propagation.inject",
    "propagation.extract",
    "metrics.getMeter",
    "DiagConsoleLogger",
    "DiagLogLevel",
    "SpanStatusCode",
    "SpanKind"
  ]
};

/**
 * @opentelemetry/api. `diag.error(message, ...args)` and its relatives write to the registered diagnostic logger;
 * `logs.getLogger(name).emit({ body })` emits a log record.
 */
export function opentelemetryApi() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default opentelemetryApi;
