import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@neondatabase/serverless",
    ecosystem: "npm",
    modules: [
      "@neondatabase/serverless"
    ],
    modeledFor: "1.x"
  },
  types: {
    "Pool()": [
      "Pool"
    ],
    "Client()": [
      "Client"
    ],
    "Pool().connect()": [
      "PoolClient"
    ],
    "neon()": [
      "NeonQueryFunction"
    ]
  },
  sinks: [
    {
      api: "neon().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "neon().unsafe",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "Pool().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ]
    },
    {
      api: "Client().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ]
    },
    {
      api: "Pool().connect().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ]
    }
  ],
  actions: [
    {
      api: "neon()()",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "neon().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Pool().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Client().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Pool().connect().query",
      kind: "db-raw",
      statement: 0
    }
  ],
  inert: [
    "neon",
    "Pool",
    "Client",
    "neon().transaction",
    "Pool().connect",
    "Pool().end"
  ]
};

/**
 * Neon's serverless driver. A query written with the tag `neon()` returns binds every `${value}`.
 * `sql.query(text, params)` runs `text` and binds `params`; `sql.unsafe(text)` puts text into a statement.
 * `Pool` and `Client` behave as node-postgres does.
 */
export function neondatabaseServerless() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default neondatabaseServerless;
