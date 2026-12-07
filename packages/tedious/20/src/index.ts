import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "tedious",
    ecosystem: "npm",
    modules: [
      "tedious"
    ],
    modeledFor: "20.x"
  },
  types: {
    "Connection()": [
      "Connection"
    ],
    "Request()": [
      "Request"
    ]
  },
  sinks: [
    {
      api: "Request",
      kind: "sql",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "Connection().execSql",
      kind: "db-raw"
    },
    {
      api: "Connection().execSqlBatch",
      kind: "db-raw"
    },
    {
      api: "Connection().callProcedure",
      kind: "db-raw"
    },
    {
      api: "Connection().execBulkLoad",
      kind: "db-raw"
    },
    {
      api: "Connection().prepare",
      kind: "db-raw"
    },
    {
      api: "Connection().execute",
      kind: "db-raw"
    }
  ],
  inert: [
    "Connection",
    "Request().addParameter",
    "Request().on",
    "Connection().connect",
    "Connection().on",
    "Connection().close"
  ]
};

/**
 * tedious. `new Request(sql, callback)` takes SQL text. Values added with `request.addParameter` are bound.
 *
 * ```ts
 * const request = new Request("select * from t where id = @id", done);
 * request.addParameter("id", TYPES.Int, id); // bound
 * ```
 */
export function tedious() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default tedious;
