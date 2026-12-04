import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "postgres",
    ecosystem: "npm",
    modules: [
      "postgres"
    ],
    modeledFor: "4.x"
  },
  types: {
    "default()": [
      "Sql",
      "TransactionSql",
      "ReservedSql"
    ]
  },
  callbacks: {
    "default().begin": {
      param: 0,
      is: "default()"
    },
    "default().savepoint": {
      param: 0,
      is: "default()"
    }
  },
  sinks: [
    {
      api: "default().unsafe",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "default().file",
      kind: "path",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "default()()",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "default().unsafe",
      kind: "db-raw",
      statement: 0
    }
  ],
  inert: [
    "default",
    "default().begin",
    "default().end",
    "default().json",
    "default().reserve",
    "default().identifier",
    "default().batch"
  ]
};

/**
 * Postgres.js 4. A query written with the `sql` tag binds every `${value}`. `sql.unsafe(text)` runs `text`
 * as SQL, and `sql.file(path)` reads a file.
 *
 * ```ts
 * await sql`select * from t where id = ${id}`; // bound
 * await sql.unsafe(text);                       // text runs as SQL
 * ```
 */
export function postgres() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default postgres;
