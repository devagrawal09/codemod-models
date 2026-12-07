import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "better-sqlite3",
    ecosystem: "npm",
    modules: [
      "better-sqlite3"
    ],
    modeledFor: "13.x"
  },
  types: {
    "default()": [
      "Database"
    ]
  },
  sinks: [
    {
      api: "default().prepare",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "default().exec",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "default().pragma",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "default().explain",
      kind: "sql",
      args: [
        0
      ],
      note: "runs `EXPLAIN ${text}`"
    },
    {
      api: "default",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "default().backup",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "default().loadExtension",
      kind: "path",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "default().prepare",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "default().exec",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "default().backup",
      kind: "fs-write"
    }
  ],
  inert: [
    "default().prepare().run",
    "default().prepare().get",
    "default().prepare().all",
    "default().prepare().iterate",
    "default().transaction",
    "default().close"
  ]
};

/**
 * better-sqlite3. `db.prepare(text)`, `db.exec(text)` and `db.pragma(text)` take SQL text. Values passed to
 * a statement's `run`, `get` or `all` are bound.
 *
 * ```ts
 * db.prepare("select * from t where id = ?").get(id); // text runs, id is bound
 * ```
 */
export function betterSqlite3() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default betterSqlite3;
