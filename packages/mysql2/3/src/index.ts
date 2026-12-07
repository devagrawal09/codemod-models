import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "mysql2",
    ecosystem: "npm",
    modules: [
      "mysql2",
      "mysql2/promise"
    ],
    modeledFor: "3.x"
  },
  types: {
    "createConnection()": [
      "Connection"
    ],
    "createPool()": [
      "Pool"
    ],
    "createPool().getConnection()": [
      "PoolConnection"
    ]
  },
  sinks: [
    {
      api: "createConnection().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createConnection().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().getConnection().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().getConnection().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPoolCluster().getConnection().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPoolCluster().getConnection().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().promise().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().promise().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createConnection().promise().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createConnection().promise().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPoolCluster().of().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPoolCluster().of().execute",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createConnection().prepare",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().getConnection().prepare",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createConnection().promise().prepare",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "the text is put into the statement without escaping"
    }
  ],
  sanitizers: [
    {
      api: "escape",
      for: [
        "sql"
      ]
    },
    {
      api: "escapeId",
      for: [
        "sql"
      ]
    },
    {
      api: "createConnection().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "createConnection().escapeId",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().escapeId",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().getConnection().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().getConnection().escapeId",
      for: [
        "sql"
      ]
    }
  ],
  propagators: [
    {
      api: "format"
    },
    {
      api: "createConnection().format"
    },
    {
      api: "createPool().format"
    },
    {
      api: "createPool().getConnection().format"
    }
  ],
  actions: [
    {
      api: "createConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createConnection().execute",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().execute",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().getConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().getConnection().execute",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPoolCluster().getConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPoolCluster().getConnection().execute",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().promise().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().promise().execute",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createConnection().promise().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createConnection().promise().execute",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPoolCluster().of().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPoolCluster().of().execute",
      kind: "db-raw",
      statement: 0
    }
  ],
  inert: [
    "createConnection",
    "createPool",
    "createPoolCluster",
    "createPoolCluster().getConnection",
    "createPoolCluster().of",
    "createPool().getConnection",
    "createPool().end",
    "createConnection().end",
    "createPool().getConnection().release"
  ]
};

/**
 * mysql2 3 (also `mysql2/promise`). `query(sql, values)` and `execute(sql, values)` run `sql`; `values` are
 * escaped (`query`) or bound (`execute`).
 *
 * ```ts
 * await pool.execute("select * from t where id = ?", [id]); // sql runs, values are bound
 * ```
 */
export function mysql2() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default mysql2;
