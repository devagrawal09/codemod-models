import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "knex",
    ecosystem: "npm",
    modules: [
      "knex"
    ],
    modeledFor: "3.x"
  },
  types: {
    "default()": [
      "Knex",
      "Transaction"
    ],
    "default()()": [
      "QueryBuilder"
    ]
  },
  callbacks: {
    "default().transaction": {
      param: 0,
      is: "default()"
    },
    "knex().transaction": {
      param: 0,
      is: "knex()"
    }
  },
  sinks: [
    {
      api: "default().raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().schema.raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "default()().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default()().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "default().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "default().queryBuilder().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().queryBuilder().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "default().from().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "default().from().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "knex().raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().schema.raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "knex()().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex()().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "knex().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "knex().queryBuilder().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().queryBuilder().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    },
    {
      api: "knex().from().whereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().orWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().andWhereRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().havingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().orHavingRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().orderByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().groupByRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().joinRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().fromRaw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "bindings (the second argument) are bound"
    },
    {
      api: "knex().from().withRaw",
      kind: "sql",
      args: [
        1
      ],
      variant: "raw"
    }
  ],
  actions: [
    {
      api: "default().raw",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "default()().insert",
      kind: "db-write"
    },
    {
      api: "default()().update",
      kind: "db-write"
    },
    {
      api: "default()().upsert",
      kind: "db-write"
    },
    {
      api: "default()().del",
      kind: "db-delete"
    },
    {
      api: "default()().delete",
      kind: "db-delete"
    },
    {
      api: "default()().truncate",
      kind: "db-delete"
    },
    {
      api: "default()().select",
      kind: "db-read"
    },
    {
      api: "default()().first",
      kind: "db-read"
    },
    {
      api: "default()().pluck",
      kind: "db-read"
    },
    {
      api: "default().insert",
      kind: "db-write"
    },
    {
      api: "default().update",
      kind: "db-write"
    },
    {
      api: "default().upsert",
      kind: "db-write"
    },
    {
      api: "default().del",
      kind: "db-delete"
    },
    {
      api: "default().delete",
      kind: "db-delete"
    },
    {
      api: "default().truncate",
      kind: "db-delete"
    },
    {
      api: "default().select",
      kind: "db-read"
    },
    {
      api: "default().first",
      kind: "db-read"
    },
    {
      api: "default().pluck",
      kind: "db-read"
    },
    {
      api: "default().queryBuilder().insert",
      kind: "db-write"
    },
    {
      api: "default().queryBuilder().update",
      kind: "db-write"
    },
    {
      api: "default().queryBuilder().upsert",
      kind: "db-write"
    },
    {
      api: "default().queryBuilder().del",
      kind: "db-delete"
    },
    {
      api: "default().queryBuilder().delete",
      kind: "db-delete"
    },
    {
      api: "default().queryBuilder().truncate",
      kind: "db-delete"
    },
    {
      api: "default().queryBuilder().select",
      kind: "db-read"
    },
    {
      api: "default().queryBuilder().first",
      kind: "db-read"
    },
    {
      api: "default().queryBuilder().pluck",
      kind: "db-read"
    },
    {
      api: "default().from().insert",
      kind: "db-write"
    },
    {
      api: "default().from().update",
      kind: "db-write"
    },
    {
      api: "default().from().upsert",
      kind: "db-write"
    },
    {
      api: "default().from().del",
      kind: "db-delete"
    },
    {
      api: "default().from().delete",
      kind: "db-delete"
    },
    {
      api: "default().from().truncate",
      kind: "db-delete"
    },
    {
      api: "default().from().select",
      kind: "db-read"
    },
    {
      api: "default().from().first",
      kind: "db-read"
    },
    {
      api: "default().from().pluck",
      kind: "db-read"
    },
    {
      api: "knex().raw",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "knex()().insert",
      kind: "db-write"
    },
    {
      api: "knex()().update",
      kind: "db-write"
    },
    {
      api: "knex()().upsert",
      kind: "db-write"
    },
    {
      api: "knex()().del",
      kind: "db-delete"
    },
    {
      api: "knex()().delete",
      kind: "db-delete"
    },
    {
      api: "knex()().truncate",
      kind: "db-delete"
    },
    {
      api: "knex()().select",
      kind: "db-read"
    },
    {
      api: "knex()().first",
      kind: "db-read"
    },
    {
      api: "knex()().pluck",
      kind: "db-read"
    },
    {
      api: "knex().insert",
      kind: "db-write"
    },
    {
      api: "knex().update",
      kind: "db-write"
    },
    {
      api: "knex().upsert",
      kind: "db-write"
    },
    {
      api: "knex().del",
      kind: "db-delete"
    },
    {
      api: "knex().delete",
      kind: "db-delete"
    },
    {
      api: "knex().truncate",
      kind: "db-delete"
    },
    {
      api: "knex().select",
      kind: "db-read"
    },
    {
      api: "knex().first",
      kind: "db-read"
    },
    {
      api: "knex().pluck",
      kind: "db-read"
    },
    {
      api: "knex().queryBuilder().insert",
      kind: "db-write"
    },
    {
      api: "knex().queryBuilder().update",
      kind: "db-write"
    },
    {
      api: "knex().queryBuilder().upsert",
      kind: "db-write"
    },
    {
      api: "knex().queryBuilder().del",
      kind: "db-delete"
    },
    {
      api: "knex().queryBuilder().delete",
      kind: "db-delete"
    },
    {
      api: "knex().queryBuilder().truncate",
      kind: "db-delete"
    },
    {
      api: "knex().queryBuilder().select",
      kind: "db-read"
    },
    {
      api: "knex().queryBuilder().first",
      kind: "db-read"
    },
    {
      api: "knex().queryBuilder().pluck",
      kind: "db-read"
    },
    {
      api: "knex().from().insert",
      kind: "db-write"
    },
    {
      api: "knex().from().update",
      kind: "db-write"
    },
    {
      api: "knex().from().upsert",
      kind: "db-write"
    },
    {
      api: "knex().from().del",
      kind: "db-delete"
    },
    {
      api: "knex().from().delete",
      kind: "db-delete"
    },
    {
      api: "knex().from().truncate",
      kind: "db-delete"
    },
    {
      api: "knex().from().select",
      kind: "db-read"
    },
    {
      api: "knex().from().first",
      kind: "db-read"
    },
    {
      api: "knex().from().pluck",
      kind: "db-read"
    }
  ],
  inert: [
    "default",
    "knex",
    "default().transaction",
    "default().destroy",
    "default().ref",
    "default().queryBuilder",
    "default().from",
    "knex().transaction",
    "knex().destroy",
    "knex().ref",
    "knex().queryBuilder",
    "knex().from"
  ]
};

/**
 * Knex 3. Builder calls bind their values. `knex.raw(sql, bindings)` and the `*Raw` builders (`whereRaw`,
 * `orderByRaw`, `joinRaw`, ...) put `sql` into the statement; `bindings` replace `?` and `??` and are bound.
 *
 * ```js
 * await knex("t").whereRaw("id = ?", [id]); // id is bound
 * ```
 */
export function knex() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default knex;
