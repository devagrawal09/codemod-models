import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "kysely",
    ecosystem: "npm",
    modules: [
      "kysely"
    ],
    modeledFor: "0.29.x"
  },
  types: {
    "Kysely()": [
      "Kysely",
      "Transaction",
      "ControlledTransaction"
    ]
  },
  callbacks: {
    "Kysely().transaction().execute": {
      param: 0,
      is: "Kysely()"
    },
    "Kysely().connection().execute": {
      param: 0,
      is: "Kysely()"
    }
  },
  sinks: [
    {
      api: "sql.raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "sql.lit",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "sql.id",
      kind: "sql",
      args: [
        0,
        1,
        2
      ],
      variant: "identifier"
    },
    {
      api: "sql.ref",
      kind: "sql",
      args: [
        0,
        1,
        2
      ],
      variant: "identifier"
    },
    {
      api: "sql.table",
      kind: "sql",
      args: [
        0,
        1,
        2
      ],
      variant: "identifier"
    },
    {
      api: "Kysely().dynamic.ref",
      kind: "sql",
      args: [
        0,
        1,
        2
      ],
      variant: "identifier"
    },
    {
      api: "Kysely().dynamic.table",
      kind: "sql",
      args: [
        0,
        1,
        2
      ],
      variant: "identifier"
    }
  ],
  sanitizers: [
    {
      api: "sql",
      for: [
        "sql"
      ],
      note: "values in the tagged template are bound parameters"
    },
    {
      api: "sql.val",
      for: [
        "sql"
      ]
    },
    {
      api: "sql.join",
      for: [
        "sql"
      ]
    }
  ],
  actions: [
    {
      api: "Kysely().insertInto",
      kind: "db-write"
    },
    {
      api: "Kysely().updateTable",
      kind: "db-write"
    },
    {
      api: "Kysely().replaceInto",
      kind: "db-write"
    },
    {
      api: "Kysely().mergeInto",
      kind: "db-write"
    },
    {
      api: "Kysely().deleteFrom",
      kind: "db-delete"
    },
    {
      api: "Kysely().selectFrom",
      kind: "db-read"
    },
    {
      api: "Kysely().schema.dropTable",
      kind: "db-delete"
    }
  ],
  inert: [
    "Kysely",
    "PostgresDialect",
    "MysqlDialect",
    "SqliteDialect",
    "Kysely().transaction",
    "Kysely().destroy"
  ]
};

/**
 * Kysely. Builder calls and the `sql` tag bind their values. `sql.raw(text)` and `sql.lit(value)` put text
 * into the statement as it is, and `db.dynamic.ref(name)` names a column from a string.
 *
 * ```ts
 * await sql`select * from t where id = ${id}`.execute(db); // bound
 * sql.raw(text);                                          // text is part of the statement
 * ```
 */
export function kysely() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default kysely;
